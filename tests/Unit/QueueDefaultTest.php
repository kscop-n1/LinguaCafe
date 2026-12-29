<?php

namespace Tests\Unit;

use PHPUnit\Framework\TestCase;

class QueueDefaultTest extends TestCase
{
    // Horizon only processes Redis, so a fresh install without QUEUE_CONNECTION must default to it.
    public function test_default_queue_connection_falls_back_to_redis(): void
    {
        $source = file_get_contents(__DIR__ . '/../../config/queue.php');

        $this->assertMatchesRegularExpression(
            "/'default'\s*=>\s*env\('QUEUE_CONNECTION',\s*'redis'\)/",
            $source
        );
    }

    public function test_readme_documents_redis_default(): void
    {
        $readme = file_get_contents(__DIR__ . '/../../config/README.md');

        // The base README already said "Defaults to `redis` in production", so assert the wording only the corrected line has.
        $this->assertStringContainsString(
            '`QUEUE_CONNECTION` (Defaults to `redis`, the only connection Horizon processes;',
            $readme
        );
    }
}
