<?php

namespace Tests\Feature;

use App\Services\TextBlockService;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;
use Mockery;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class ReaderPreparationTest extends TestCase
{
    public static function responses(): array
    {
        $cases = json_decode(file_get_contents(__DIR__ . '/../Fixtures/reader/input.json'));
        $responses = json_decode(file_get_contents(__DIR__ . '/../Fixtures/reader/responses.json'));
        $data = [];
        foreach ($cases as $index => $case) {
            $data[$case->language . '-' . $index] = [$case, $responses[$index]];
        }
        return $data;
    }

    #[DataProvider('responses')]
    public function test_reader_response_matches_captured_base_bytes(object $case, string $expected): void
    {
        $rows = collect($case->rows);
        $builder = Mockery::mock(Builder::class);
        // Only this read is allowed: a new query or write fails the mock contract.
        DB::shouldReceive('table')->once()->with('encountered_words')->andReturn($builder);
        $builder->shouldReceive('where')->once()->with('user_id', 7)->andReturnSelf();
        $builder->shouldReceive('where')->once()->with('language', $case->language)->andReturnSelf();
        $builder->shouldReceive('whereIn')->once()->with('word', $case->unique)->andReturnSelf();
        $builder->shouldReceive('get')->once()->andReturn($rows);

        $service = new TextBlockService(7, $case->language);
        $service->setProcessedWords($case->processed);
        $service->uniqueWords = $case->unique;
        $service->phrases = $case->phrases;
        $service->words = [(object) ['word' => 'stale output must be cleared']];
        $service->prepareTextForReader();

        $this->assertSame($expected, response()->json($service->getReaderData())->getContent());
        $this->assertSame($rows, $service->uniqueWords);
        foreach ($case->processed as $index => $word) {
            // Existing callers observe these objects being enriched in place.
            $this->assertSame($word, $service->words[$index]);
        }
    }

    public function test_lookup_is_rebuilt_for_each_call(): void
    {
        $builder = Mockery::mock(Builder::class);
        DB::shouldReceive('table')->twice()->with('encountered_words')->andReturn($builder);
        $builder->shouldReceive('where')->with('user_id', 7)->andReturnSelf();
        $builder->shouldReceive('where')->with('language', 'english')->andReturnSelf();
        $builder->shouldReceive('whereIn')->with('word', ['hello'])->andReturnSelf();
        $builder->shouldReceive('get')->twice()->andReturn(
            collect([(object) ['word' => 'hello', 'stage' => 0, 'lookup_count' => 4, 'reading' => 'first']]),
            collect([])
        );
        $service = new TextBlockService(7, 'english');
        $word = (object) ['word' => 'HELLO', 'phrase_ids' => []];
        $service->setProcessedWords([$word]);
        $service->uniqueWords = ['hello'];
        $service->prepareTextForReader();
        $this->assertSame([0, 4, 'first'], [$word->stage, $word->lookup_count, $word->furigana]);

        $service->uniqueWords = ['hello'];
        $service->prepareTextForReader();
        $this->assertSame([1, 0, ''], [$word->stage, $word->lookup_count, $word->furigana]);
        $this->assertCount(1, $service->words);
        $this->assertCount(0, $service->uniqueWords);
    }
}
