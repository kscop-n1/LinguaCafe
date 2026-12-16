import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import AdminSettingsLayout from '../../resources/js/components/Admin/AdminSettingsLayout.vue';

const stubNames = [
    'v-tabs', 'v-tab', 'v-window', 'v-window-item',
    'admin-dashboard', 'admin-user-settings', 'admin-language-settings',
    'admin-dictionary-settings', 'admin-font-type-settings', 'admin-api-settings',
    'admin-review-settings',
];

function mountLayout(params, { admin = true } = {}) {
    const stubs = {};
    stubNames.forEach((name) => { stubs[name] = { template: '<div><slot /></div>' }; });

    return mount(AdminSettingsLayout, {
        props: { language: 'spanish' },
        global: {
            stubs,
            mocks: {
                $route: { path: '/admin', params },
                $router: { push: () => {} },
                $store: { getters: { 'shared/userAdmin': admin } },
            },
        },
    });
}

describe('AdminSettingsLayout default tab', () => {
    it('opens the Dashboard tab when vue-router 4 reports the missing optional page as an empty string', () => {
        expect(mountLayout({ page: '' }).vm.tab).toBe(0);
    });

    it('opens the Dashboard tab when the page param is absent', () => {
        expect(mountLayout({}).vm.tab).toBe(0);
    });

    it('falls back to the Dashboard tab for an unknown page', () => {
        expect(mountLayout({ page: 'nonexistent' }).vm.tab).toBe(0);
        expect(mountLayout({ page: 'toString' }).vm.tab).toBe(0);
    });

    it.each([
        ['dashboard', 0], ['users', 1], ['languages', 2], ['dictionaries', 3],
        ['font-types', 4], ['api', 5], ['reviews', 6],
    ])('still opens the %s tab', (page, index) => {
        expect(mountLayout({ page }).vm.tab).toBe(index);
    });

    it('keeps the permission message for non-admin users', () => {
        const wrapper = mountLayout({ page: '' }, { admin: false });

        expect(wrapper.text()).toContain('You do not have permission to access this page.');
    });
});
