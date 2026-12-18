<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\File;
use Tests\TestCase;

class CacheSerializationTest extends TestCase
{
    public function test_file_cache_preserves_arrays_and_rejects_object_hydration(): void
    {
        $this->travelTo(new \DateTimeImmutable('2026-12-13 12:00:00 UTC'));
        $path = storage_path('framework/testing/cache-serialization');
        config(['cache.stores.file.path' => $path]);
        Cache::forgetDriver('file');
        try {
            $cache = Cache::store('file');
            $value = ['count' => 2, 'words' => ['Casa', 'casa', '東京']];
            $cache->put('array', $value, 60);
            $this->assertSame($value, $cache->get('array'));
            $cache->put('object', (object) ['value' => 'untrusted'], 60);
            $this->assertNotInstanceOf(\stdClass::class, $cache->get('object'));
        } finally {
            Cache::forgetDriver('file');
            File::deleteDirectory($path);
        }
    }
}
