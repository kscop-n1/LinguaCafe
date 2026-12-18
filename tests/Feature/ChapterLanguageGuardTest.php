<?php

namespace Tests\Feature;

use App\Enums\ChapterProcessingStatusEnum;
use App\Models\Book;
use App\Models\Chapter;
use App\Models\EncounteredWord;
use App\Models\Phrase;
use App\Models\User;
use App\Services\GoalService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class ChapterLanguageGuardTest extends TestCase
{
    use RefreshDatabase;

    private User $reader;

    protected function setUp(): void
    {
        parent::setUp();
        $this->travelTo(\Carbon\Carbon::parse('2026-12-15 12:00:00'));
        foreach ([1, 2] as $id) {
            User::factory()->create([
                'id' => $id,
                'name' => 'Reader ' . $id,
                'email' => 'reader' . $id . '@example.test',
                'remember_token' => null,
                'selected_language' => 'german',
            ]);
        }
        $this->reader = User::findOrFail(1);
        DB::table('settings')->insert(['name' => 'reviewIntervals', 'value' => '{}']);
        (new GoalService())->createGoalsForLanguage(1, 'german');
        foreach ([[1, 1, 'german'], [2, 1, 'spanish'], [3, 2, 'german']] as [$id, $owner, $language]) {
            Book::forceCreate(['id' => $id, 'user_id' => $owner, 'language' => $language, 'name' => 'Book ' . $id]);
            $chapter = Chapter::forceCreate([
                'id' => $id, 'user_id' => $owner, 'book_id' => $id, 'language' => $language,
                'name' => 'Chapter ' . $id, 'raw_text' => 'hallo', 'read_count' => 0, 'word_count' => 1,
                'processing_status' => ChapterProcessingStatusEnum::PROCESSED->value,
                'unique_words' => '["hallo"]', 'unique_word_ids' => '[' . $id . ']',
                'unique_phrase_ids' => '[]', 'subtitle_timestamps' => '[]',
            ]);
            $chapter->setProcessedText([(object) ['word' => 'hallo', 'phrase_ids' => []]]);
            $chapter->save();
            EncounteredWord::forceCreate([
                'id' => $id, 'user_id' => $owner, 'language' => $language, 'word' => 'hallo',
                'stage' => 2, 'read_count' => 0, 'kanji' => '', 'reading' => '',
                'base_word' => 'hallo', 'base_word_reading' => '', 'lemma' => '', 'translation' => '',
            ]);
        }
        EncounteredWord::forceCreate([
            'id' => 4, 'user_id' => 1, 'language' => 'german', 'word' => 'lernen',
            'stage' => -1, 'kanji' => '', 'reading' => '', 'base_word' => 'lernen',
            'base_word_reading' => '', 'lemma' => '', 'translation' => '',
        ]);
        Phrase::forceCreate([
            'id' => 1, 'user_id' => 1, 'language' => 'german', 'words' => '["guten","tag"]',
            'reading' => '', 'translation' => '', 'stage' => -1, 'words_searchable' => 'guten tag',
        ]);
    }

    public static function rejectedChapters(): array
    {
        return ['foreign language' => [2], 'other owner' => [3], 'missing chapter' => [999]];
    }

    #[DataProvider('rejectedChapters')]
    public function test_reader_refuses_invalid_chapter_without_writes(int $chapterId): void
    {
        $before = $this->readingState();
        $this->actingAs($this->reader)->postJson('/chapters/get/reader', [
            'chapterId' => $chapterId, 'language' => 'spanish', 'userId' => 2,
        ])->assertStatus(500)->assertJsonPath('message', 'Chapter could not be found.');
        $this->assertSame($before, $this->readingState());
    }

    public function test_reader_still_requires_processed_chapter(): void
    {
        Chapter::where('id', 1)->update(['processing_status' => ChapterProcessingStatusEnum::UNPROCESSED->value]);
        $this->test_reader_refuses_invalid_chapter_without_writes(1);
    }

    #[DataProvider('rejectedChapters')]
    public function test_finish_refuses_invalid_chapter_before_any_writes(int $chapterId): void
    {
        foreach ([false, true] as $automaticUpdates) {
            $before = $this->readingState();
            $this->actingAs($this->reader)->postJson('/chapters/finish', $this->finishPayload($chapterId, $automaticUpdates))
                ->assertStatus(500)
                ->assertJsonPath('message', 'Chapter does not exist, or it belongs to a different user.');
            $this->assertSame($before, $this->readingState());
        }
    }

    public function test_same_language_reader_returns_real_word_state_without_writes(): void
    {
        $before = $this->readingState();
        $this->actingAs($this->reader)->postJson('/chapters/get/reader', ['chapterId' => 1])
            ->assertOk()->assertJsonPath('language', 'german')->assertJsonPath('chapterId', 1)
            ->assertJsonCount(1, 'uniqueWords')->assertJsonPath('uniqueWords.0.id', 1)
            ->assertJsonPath('words.0.word', 'hallo')->assertJsonPath('words.0.stage', 2);
        $this->assertSame($before, $this->readingState());
    }

    public function test_same_language_finish_updates_words_phrases_and_reading_progress(): void
    {
        $this->actingAs($this->reader)->postJson('/chapters/finish', $this->finishPayload(1, true))->assertOk();
        $this->assertDatabaseHas('chapters', ['id' => 1, 'read_count' => 1]);
        $this->assertDatabaseHas('encountered_words', ['id' => 1, 'stage' => 0, 'read_count' => 7]);
        $this->assertDatabaseHas('encountered_words', ['id' => 4, 'stage' => 0]);
        $this->assertDatabaseHas('phrases', ['id' => 1, 'stage' => 0]);
        $this->assertDatabaseHas('goal_achievements', [
            'user_id' => 1, 'language' => 'german', 'day' => '2026-12-15', 'achieved_quantity' => 1,
        ]);
        // Submitted IDs belonging to another user must retain their existing state.
        $this->assertDatabaseHas('encountered_words', ['id' => 3, 'stage' => 2, 'read_count' => 0]);
        $this->assertDatabaseHas('chapters', ['id' => 2, 'read_count' => 0]);
    }

    public function test_same_language_finish_with_automatic_updates_disabled(): void
    {
        $this->actingAs($this->reader)->postJson('/chapters/finish', $this->finishPayload(1, false))->assertOk();
        $this->assertDatabaseHas('chapters', ['id' => 1, 'read_count' => 1]);
        $this->assertDatabaseHas('encountered_words', ['id' => 1, 'stage' => 2, 'read_count' => 0]);
        $this->assertDatabaseHas('phrases', ['id' => 1, 'stage' => -1]);
        $this->assertDatabaseCount('goal_achievements', 1);
    }

    private function finishPayload(int $chapterId, bool $automaticUpdates): array
    {
        return [
            'chapterId' => $chapterId, 'language' => 'spanish', 'userId' => 2,
            'autoMoveWordsToKnown' => $automaticUpdates, 'autoLevelUpWords' => $automaticUpdates,
            'uniqueWords' => json_encode([
                ['id' => 1, 'stage' => 2, 'read_count' => 7],
                ['id' => 3, 'stage' => 2, 'read_count' => 7],
            ]),
            'leveledUpWords' => '[4]', 'leveledUpPhrases' => '[1]',
        ];
    }

    private function readingState(): array
    {
        $state = [];
        foreach (['encountered_words', 'chapters', 'books', 'phrases', 'goals', 'goal_achievements', 'users'] as $table) {
            $state[$table] = DB::table($table)->orderBy('id')->get()->map(fn ($row) => (array) $row)->all();
        }
        return $state;
    }
}
