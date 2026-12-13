# PHP 8.4 and Laravel 12

This upgrade keeps the existing application configuration and database schema.
Back up the database and persistent storage before deploying. Keep the existing
application key and database/storage mounts, then follow
[the Docker update checklist](../../DOCKER_UPDATE_CHECKLIST.md).

Both PHP images and CI use PHP 8.4. Composer requires `^8.4` and resolves against
`8.4.0`, the minimum supported runtime, rather than the machine running Composer.
The lock file targets Laravel 12, PHPUnit 11 and compatible stable first-party
packages, including Reverb 1. Predis moves to version 3 because Composer rejects
all available version 2 releases for security advisories. Laravel owns the Redis
connection; the application does not use Predis APIs directly.

## Laravel 11 to 12 guide review

Reviewed against the [official upgrade guide](https://laravel.com/docs/12.x/upgrade).

| Guide item | Application handling |
| --- | --- |
| Dependencies | Framework constraint is `^12.0`; PHPUnit stays on the recommended major 11. First-party packages and transitive dependencies are resolved in `composer.lock`. Pest is not installed. |
| Carbon 3 | The base lock already used Carbon 3. Application date arithmetic uses explicit dates and formatting, with no `diffIn*` return-value assumptions. Existing review and vocabulary tests cover scheduling. |
| Laravel installer | No installer is part of the application or its build. Global developer tools need no repository change. |
| Password token repository constructor | No custom repository or direct construction; framework-managed expiration configuration remains unchanged. |
| Concurrency result keys | No `Concurrency::run` calls. |
| Container defaults | No injectable class parameter defaults that rely on resolving a non-null instance. `BackupService` has optional scalar/array configuration with intentional null fallbacks. |
| Schema inspection | No application calls to `getTables`, `getViews`, `getTypes` or `getTableListing`. Diagnostic Artisan output may include multiple schemas, as documented upstream. |
| Database constructors and removed APIs | Migrations use framework-provided Blueprint instances. No custom driver, grammar construction, `withTablePrefix` or removed grammar setters. |
| UUID model traits | No `HasUuids` or `HasVersion7Uuids` traits. User UUIDs are explicitly generated with `Str::uuid()`. |
| Nested request merging | No `mergeIfMissing` calls. |
| Named-route precedence | Checked for duplicate registered route names; no application dependency on the changed precedence. |
| Local storage root | `config/filesystems.php` explicitly keeps the local root at `storage/app`, preserving import, image, font and tokenizer paths. |
| Image validation | Book-cover requests already use `file` plus an explicit raster MIME allowlist, rather than the `image` rule. SVG defaults need no change. |
| Skeleton/configuration changes | Existing bootstrap, authentication, Horizon, Reverb, filesystem and application-specific configuration are retained. No wholesale skeleton replacement. |

No database migration is added. Verification creates the base schema with the
base revision's exact Laravel 11 lock file, preserves fixture data, then runs
`php artisan migrate --force` under the upgraded runtime.

## Session compatibility

Laravel 12's session guard writes the password hash during login. The existing
login controller then calls `logoutOtherDevices`, which rehashes the password.
Refresh the current session's hash through `Auth::hashPasswordForCookie` after
that call so `auth.session` accepts the new login and still rejects older
sessions. Regression coverage exercises a fresh guard on subsequent requests,
stale-session rejection and invalid-password access denial. The runtime smoke
also uses separate HTTP requests and browser rendering.

## Verification

Use MySQL 8.0 and the project Compose files with isolated storage, a unique
project name, generated container names and dynamically allocated loopback ports.
Record created container IDs and stop/remove only those IDs. Never reuse an
installation's database or storage for these checks.

Run the required CI commands with Node 20.19 and PHP 8.4. Ensure the frontend
suite runs with `NODE_ENV=test`; an inherited production environment prevents
its mounted Vue stubs from rendering on the untouched base as well. Install
frontend development dependencies explicitly when the shell exports production
mode. PHP verification includes extension/platform checks and an `E_ALL` syntax
scan as well as PHPUnit and runtime boot to surface PHP 8.4 deprecations.

The stage evidence folder records commands, results, UTC times, runtime smoke
outcomes and deferred observations.
