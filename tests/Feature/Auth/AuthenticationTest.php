<?php

namespace Tests\Feature\Auth;

use App\Models\User;
use Illuminate\Support\Facades\Auth;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AuthenticationTest extends TestCase
{
    use RefreshDatabase;

    public function test_users_can_authenticate_using_the_login_screen(): void
    {
        $user = User::factory()->create();

        $response = $this->post('/login', [
            'email' => $user->email,
            'password' => 'password',
        ]);

        $this->assertAuthenticated();
        $response->assertOk();
    }

    public function test_login_keeps_the_current_session_and_rejects_a_stale_password_hash(): void
    {
        $this->travelTo(new \DateTimeImmutable('2026-12-13 12:00:00 UTC'));
        $user = User::factory()->create(['id' => 1001]);
        $previousHash = Auth::hashPasswordForCookie($user->getAuthPassword());
        $sessionKey = 'password_hash_' . Auth::getDefaultDriver();

        $this->post('/login', [
            'email' => $user->email,
            'password' => 'password',
        ])->assertOk()->assertSessionHas(
            $sessionKey,
            Auth::hashPasswordForCookie($user->fresh()->getAuthPassword())
        );

        // Rebuild the guard so the next request loads the user from the session.
        Auth::forgetGuards();
        $this->get('/users/is-password-changed')->assertOk();
        $this->assertAuthenticatedAs($user);

        $this->withSession([$sessionKey => $previousHash]);
        Auth::forgetGuards();
        $this->get('/users/is-password-changed')->assertRedirect('/login');
        $this->assertGuest();
    }

    public function test_users_can_not_authenticate_with_invalid_password(): void
    {
        $user = User::factory()->create();

        $this->post('/login', [
            'email' => $user->email,
            'password' => 'wrong-password',
        ]);

        $this->assertGuest();
        Auth::forgetGuards();
        $this->get('/users/is-password-changed')->assertRedirect('/login');
    }

    public function test_users_can_logout(): void
    {
        $user = User::factory()->create();

        $response = $this->actingAs($user)->post('/logout');

        $this->assertGuest();
        $response->assertNoContent();
    }
}
