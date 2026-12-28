<?php

namespace Tests\Feature;

use App\Models\Setting;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

// The theme editor sends back what it loaded. The server must store and return
// those bytes unchanged, including mixed-case hex values and key order.
class UserThemeSettingsBytesTest extends TestCase
{
    use RefreshDatabase;

    private function palette(array $keys, array $overrides): array
    {
        $palette = [];
        foreach ($keys as $key) {
            $palette[$key] = '#A1B2C3';
        }

        return array_merge($palette, $overrides);
    }

    public static function themeFixtures(): array
    {
        $full = [];
        for ($i = 1; $i <= 33; $i++) {
            $full[] = 'key' . $i;
        }

        $legacy = array_slice($full, 0, 18);

        return [
            'full shape' => [$full, ['key1' => '#3f7a5c', 'key2' => '#12AbCd'], []],
            'legacy 18-key shape' => [$legacy, ['key1' => '#c5947d'], []],
            'e-ink extra keys' => [$full, ['key3' => '#111111'], ['name' => 'eink', 'secondary' => '#AaBbCc']],
        ];
    }

    #[DataProvider('themeFixtures')]
    public function test_theme_and_text_styling_bytes_survive_update_and_read(array $keys, array $overrides, array $extras): void
    {
        $user = User::factory()->create();
        $themes = [
            'light' => $this->palette($keys, $overrides),
            'dark' => $this->palette($keys, ['key1' => '#2A2930']),
            'eink' => array_merge($extras, $this->palette($keys, ['key2' => '#000000'])),
        ];
        $textStyling = [
            'light' => ['known' => ['backgroundColor' => '#7a3e9d', 'borderWidth' => 2, 'wavyUnderline' => false]],
            'dark' => ['known' => ['textColor' => '#FfEeDd']],
        ];

        $this->actingAs($user)
            ->postJson('/settings/user/update', ['settings' => ['vuetifyThemes' => $themes, 'textStyling' => $textStyling]])
            ->assertOk();

        $this->assertSame(
            json_encode($themes),
            Setting::where('user_id', $user->id)->where('name', 'vuetifyThemes')->value('value')
        );
        $this->assertSame(
            json_encode($textStyling),
            Setting::where('user_id', $user->id)->where('name', 'textStyling')->value('value')
        );

        $response = $this->actingAs($user)
            ->postJson('/settings/user/get', ['settingNames' => ['vuetifyThemes', 'textStyling']])
            ->assertOk();

        $this->assertSame(json_encode($themes), json_encode($response->json('vuetifyThemes')));
        $this->assertSame(json_encode($textStyling), json_encode($response->json('textStyling')));
    }

    public function test_update_without_text_styling_leaves_the_stored_row_alone(): void
    {
        $user = User::factory()->create();
        $textStyling = ['light' => ['known' => ['backgroundColor' => '#7a3e9d']]];

        $this->actingAs($user)->postJson('/settings/user/update', ['settings' => ['textStyling' => $textStyling]])->assertOk();
        $this->actingAs($user)->postJson('/settings/user/update', ['settings' => ['vuetifyThemes' => ['light' => ['primary' => '#3f7a5c']]]])->assertOk();

        $this->assertSame(
            json_encode($textStyling),
            Setting::where('user_id', $user->id)->where('name', 'textStyling')->value('value')
        );
    }
}
