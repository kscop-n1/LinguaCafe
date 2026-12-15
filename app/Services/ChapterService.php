<?php

namespace App\Services;

use App\Models\Book;
use App\Models\Phrase;

use App\Models\Chapter;
use App\Services\BookService;
use App\Services\GoalService;

use App\Models\EncounteredWord;
use App\Enums\ChapterProcessingStatusEnum;
use App\Services\TextBlockService;
use Illuminate\Support\Facades\DB;


class ChapterService {
    private $bookService;

    public function __construct() {
        $this->bookService = new BookService();
    }

    public function getChaptersForBook($userId, $bookId, $page = 1, $perPage = 50, $all = false) {
        $page = max(1, intval($page));
        $perPage = min(100, max(1, intval($perPage)));

        $book = Book
            ::where('id', $bookId)
            ->where('user_id', $userId)
            ->first();

        if (!$book) {
            throw new \Exception('Book does not exist, or it belongs to a different user.');
        }

        $chapterQuery = Chapter
            ::select(['id', 'name', 'read_count', 'word_count', 'unique_word_ids', 'processing_status'])
            ->where('book_id', $bookId)
            ->where('user_id', $userId)
            ->orderBy('id');

        if ($all) {
            $total = (clone $chapterQuery)->count();
            $chapters = $chapterQuery->get();
            $currentPage = 1;
            $lastPage = 1;
            $responsePerPage = $total;
        } else {
            $paginator = $chapterQuery->paginate($perPage, ['*'], 'page', $page);
            $chapters = collect($paginator->items());
            $total = $paginator->total();
            $currentPage = $paginator->currentPage();
            $lastPage = $paginator->lastPage();
            $responsePerPage = $paginator->perPage();
        }

        foreach ($chapters as $chapter) {
            $chapter->wordCount = $this->emptyWordCount($chapter);
            $chapter->wordCountsLoaded = false;
        }

        foreach ($this->getChapterWordCountUpdates($userId, $book, $chapters) as $chapterId => $chapterUpdate) {
            $chapter = $chapters->firstWhere('id', $chapterId);

            if (!$chapter) {
                continue;
            }

            $chapter->wordCount = $chapterUpdate->wordCount;
            $chapter->wordCountsLoaded = true;
        }

        foreach ($chapters as $chapter) {
            unset($chapter->unique_word_ids);
        }

        $data = new \stdClass();
        $data->book = $book;
        $data->chapters = $chapters->values();
        $data->currentPage = $currentPage;
        $data->lastPage = $lastPage;
        $data->perPage = $responsePerPage;
        $data->total = $total;

        return $data;
    }

    public function getChaptersBookCount($userId, $userUuid, $bookId, $chapterIds = []) {
        $book = Book
            ::where('id', $bookId)
            ->where('user_id', $userId)
            ->first();

        if (!$book) {
            throw new \Exception('Book does not exist, or it belongs to a different user.');
        }

        $chapterIds = array_values(array_filter(array_map('intval', $chapterIds), function($chapterId) {
            return $chapterId >= 0;
        }));

        if (!count($chapterIds)) {
            return [];
        }

        $chapters = Chapter
            ::where('book_id', $bookId)
            ->where('user_id', $userId)
            ->whereIn('id', $chapterIds)
            ->select(['id', 'word_count', 'unique_word_ids', 'processing_status'])
            ->orderBy('id')
            ->get();

        $chaptersWithWordCounts = $this->getChapterWordCountUpdates($userId, $book, $chapters);
        $chapterCount = count($chaptersWithWordCounts);
        $chunkedChapterUpdates = [];
        $chapterIndex = 0;

        foreach ($chaptersWithWordCounts as $chapterId => $chapterUpdate) {
            $chunkedChapterUpdates[$chapterId] = $chapterUpdate;
            $chapterIndex++;

            if ($chapterIndex % 50 === 0 || $chapterIndex === $chapterCount) {
                event(new \App\Events\ChapterStateUpdatedEvent($userUuid, $chunkedChapterUpdates));
            }
        }

        return $chaptersWithWordCounts;
    }

    private function getChapterWordCountUpdates($userId, $book, $chapters) {
        $wordIds = [];

        foreach ($chapters as $chapter) {
            if ($chapter->processing_status !== ChapterProcessingStatusEnum::PROCESSED->value) {
                continue;
            }

            $chapterWordIds = json_decode($chapter->unique_word_ids);
            if (is_array($chapterWordIds)) {
                $wordIds = array_merge($wordIds, $chapterWordIds);
            }
        }

        $wordIds = array_values(array_unique(array_map('intval', $wordIds)));
        $words = EncounteredWord
            ::select(['id', 'word', 'stage'])
            ->validVocabularyToken()
            ->where('user_id', $userId)
            ->where('language', $book->language)
            ->whereIn('id', $wordIds)
            ->get()
            ->keyBy('id')
            ->toArray();

        $chaptersWithWordCounts = [];
        foreach ($chapters as $chapter) {
            if ($chapter->processing_status !== ChapterProcessingStatusEnum::PROCESSED->value) {
                continue;
            }

            $currentChapterWordCounts = new \stdClass();
            $currentChapterWordCounts->wordCount = $chapter->getWordCounts($words);

            $chaptersWithWordCounts[$chapter->id] = $currentChapterWordCounts;
        }

        return $chaptersWithWordCounts;
    }

    public function getChapterForEditor($userId, $chapterId) {
        $chapter = Chapter::
            select(['name', 'raw_text', 'type'])
            ->where('id', $chapterId)
            ->where('user_id', $userId)
            ->first();

        if (!$chapter) {
            throw new \Exception('Chapter does not exist, or it belongs to a different user.');
        }

        $chapter->raw_text = str_replace(" NEWLINE \r\n", "\r\n", $chapter->raw_text);

        return $chapter;
    }

    public function getChapterForReader($userId, $language, $languagesWithoutSpaces, $chapterId) {
        $chapter = Chapter
            ::where('id', $chapterId)
            ->where('user_id', $userId)
            ->where('language', $language)
            ->where('processing_status', ChapterProcessingStatusEnum::PROCESSED->value)
            ->first();

        if (!$chapter) {
            throw new \Exception('Chapter could not be found.');
        }

        $book = Book
            ::where('id', $chapter->book_id)
            ->where('user_id', $userId)
            ->first();

        $words = $chapter->getProcessedText();

        $nextChapter = Chapter
            ::where('user_id', $userId)
            ->where('book_id', $book->id)
            ->where('id', '>', $chapter->id)
            ->where('processing_status', ChapterProcessingStatusEnum::PROCESSED->value)
            ->orderBy('id')
            ->value('id');

        $textBlock = new TextBlockService($userId, $language);
        $textBlock->setProcessedWords($words);
        $textBlock->collectUniqueWords();
        $textBlock->prepareTextForReader();
        $textBlock->indexPhrases();

        $data = new \stdClass();
        $data->type = $chapter->type;
        $data->subtitleTimestamps = $chapter->subtitle_timestamps;
        $data->words = $textBlock->words;
        $data->uniqueWords = $textBlock->uniqueWords;
        $data->phrases = $textBlock->phrases;
        $data->bookName = $book->name;
        $data->chapterId = $chapter->id;
        $data->chapterName = $chapter->name;
        $data->bookId = $book->id;
        $data->language = $chapter->language;
        $data->languageSpaces = !in_array($chapter->language, $languagesWithoutSpaces, true);
        $data->nextChapter = $nextChapter ?: -1;
        $data->wordCount = $chapter->word_count;

        return $data;
    }

    private function emptyWordCount($chapter) {
        $wordCount = new \stdClass();
        $wordCount->total = $chapter->word_count;
        $wordCount->unique = -1;
        $wordCount->known = -1;
        $wordCount->highlighted = -1;
        $wordCount->new = -1;

        return $wordCount;
    }

    public function finishChapter($userId, $chapterId, $autoMoveWordsToKnown, $uniqueWords, $autoLevelUpWords, $leveledUpWords, $leveledUpPhrases, $language) {
        $chapter = Chapter
            ::where('id', $chapterId)
            ->where('user_id', $userId)
            ->where('language', $language)
            ->first();

        if (!$chapter) {
            throw new \Exception('Chapter does not exist, or it belongs to a different user.');
        }

        // automove words that the user sees the first time,
        // but they already know it to learned stage.
        DB::beginTransaction();
        if ($autoMoveWordsToKnown) {
            foreach ($uniqueWords as $uniqueWordData) {
                $saveData = [];
                $saveData['read_count'] = $uniqueWordData->read_count;

                if ($uniqueWordData->stage == 2) {
                    $saveData['stage'] = 0;
                }

                EncounteredWord
                    ::where('id', $uniqueWordData->id)
                    ->where('user_id', $userId)
                    ->update($saveData);
            }
        }

        DB::commit();

        // increase chapter read count
        $chapter->read_count ++;
        $chapter->save();

        // updage today's reading achievement
        (new GoalService())->updateGoalAchievement($userId, $language, 'read_words', $chapter->word_count);

        // level up phrases
        if (!$autoLevelUpWords) {
            return true;
        }

        foreach ($leveledUpPhrases as $phraseId) {
            $phrase = Phrase
                ::where('id', $phraseId)
                ->where('user_id', $userId)
                ->where('language', $language)
                ->first();

            if (!$phrase) {
                throw new \Exception('Leveled up phrase not found.');
            }

            $phrase->setStage($phrase->stage + 1);
            $phrase->save();
        }

        // level up words
        foreach ($leveledUpWords as $wordId) {
            $word = EncounteredWord
                ::where('id', $wordId)
                ->where('user_id', $userId)
                ->where('language', $language)
                ->first();

            if (!$word) {
                throw new \Exception('Leveled up word not found.');
            }

            $word->setStage($word->stage + 1);
            $word->save();
        }

        return true;
    }

    public function createChapter($userId, $userUuid, $bookId, $chapterName, $chapterText) {

        // retrieve book
        $book = Book
            ::where('id', $bookId)
            ->where('user_id', $userId)
            ->first();

        if (!$book) {
            throw new \Exception('Book does not exist, or it belongs to a different user.');
        }

        $chapter = new Chapter();
        $chapter->user_id = $userId;
        $chapter->processing_status = ChapterProcessingStatusEnum::UNPROCESSED->value;
        $chapter->name = $chapterName;
        $chapter->type = 'text';
        $chapter->subtitle_timestamps = '';
        $chapter->read_count = 0;
        $chapter->word_count = 0;
        $chapter->book_id = $bookId;
        $chapter->language = $book->language;
        $chapter->unique_words = '';
        $chapter->save();

        $this->updateChapter($userId, $userUuid, $chapter->id, $chapter->name, $chapterText);

        return true;
    }

    // updates the name and text of a chapter
    public function updateChapter($userId, $userUuid, $chapterId, $chapterName, $chapterText) {
        DB::disableQueryLog();

        // retrieve chapter
        $chapter = Chapter
            ::where('id', $chapterId)
            ->where('user_id', $userId)
            ->first();

        if (!$chapter) {
            throw new \Exception('Chapter does not exist, or it belongs to a different user.');
        }

        // update chapter data
        $chapter->raw_text = $chapterText;
        $chapter->name = $chapterName;
        $chapter->processing_status = ChapterProcessingStatusEnum::UNPROCESSED->value;
        $chapter->save();

        \App\Jobs\ProcessChapter::dispatch($userId, $userUuid, $chapter->id, $chapter->language);

        return true;
    }

    // processes a chapter's raw text, and returns the amount of words in the chapter
    public function processChapterText($userId, $chapterId) {
        DB::disableQueryLog();
        $bookId = null;

        DB::transaction(function() use(&$bookId, $userId, $chapterId) {
            // retrieve chapter
            $chapter = Chapter
                ::lockForUpdate()
                ->where('id', $chapterId)
                ->where('user_id', $userId)
                ->first();

            if (!$chapter) {
                throw new \Exception('Chapter does not exist, or it belongs to a different user.');
            }

            // process text
            $textBlock = new TextBlockService($userId, $chapter->language);

            if ($chapter->type == 'text') {
                $textBlock->rawText = $chapter->raw_text;
                $textBlock->tokenizeRawText();
                $timeStamps = [];
            } else {
                $textBlock->rawText = $chapter->raw_text;
                $timeStamps = $textBlock->tokenizeRawSubtitles();
            }

            $textBlock->processTokenizedWords();
            $textBlock->collectUniqueWords();
            $textBlock->updateAllPhraseIds();
            $textBlock->createNewEncounteredWords();

            // collect unique word ID-s
            $uniqueWordIds = DB
                ::table('encountered_words')
                ->select('id')
                ->where('user_id', $userId)
                ->where('language', $chapter->language)
                ->whereIn('word', $textBlock->uniqueWords)
                ->pluck('id')
                ->toArray();

            // update chapter word data
            $chapter->word_count = $textBlock->getWordCount();
            $chapter->unique_words = json_encode($textBlock->uniqueWords);
            $chapter->unique_word_ids = json_encode($uniqueWordIds);
            $chapter->setProcessedText($textBlock->processedWords);
            $chapter->refreshUniquePhraseIds();
            $chapter->subtitle_timestamps = json_encode($timeStamps);
            $chapter->processing_status = ChapterProcessingStatusEnum::PROCESSED->value;
            $chapter->save();

            $bookId = $chapter->book_id;
        });

        $this->bookService->updateBookWordCount($userId, $bookId);
    }

    public function deleteChapter($userId, $chapterId) {

        // retrieve chapter
        $chapter = Chapter
            ::where('user_id', $userId)
            ->where('id', $chapterId)
            ->first();

        // check if chapter is found
        if (!$chapter) {
            throw new \Exception('Chapter does not exist, or it belongs to a different user.');
        }

        // delete chapter
        $chapter->delete();

        // update book word counts
        $this->bookService->updateBookWordCount($userId, $chapter->book_id);

        return true;
    }

    public function retryFailedChapters($userId, $userUuid, $bookId) {

        $chapters = Chapter
            ::where('user_id', $userId)
            ->where('book_id', $bookId)
            ->get();

        $chapters->each(function($chapter) use($userId, $userUuid) {
            if ($chapter->processing_status !== ChapterProcessingStatusEnum::FAILED->value)  {
                return;
            }

            $chapter->processing_status = ChapterProcessingStatusEnum::UNPROCESSED->value;
            $chapter->save();

            \App\Jobs\ProcessChapter::dispatch($userId, $userUuid, $chapter->id, $chapter->language);
        });

        return true;
    }
}
