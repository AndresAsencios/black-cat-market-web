import { notify, templateBuilder } from '../template-builder.js';
import { userService } from './user-service.js';

class ProfileService {
    async read() {
        return (await userService.protectedRequest('get', '/profile'))?.data;
    }

    async save(profile) {
        return (await userService.protectedRequest('put', '/profile', profile))?.data;
    }

    async loadProfile(current) {
        try {
            const profile = await this.read();
            if (profile && current()) await templateBuilder.build('profile', profile, 'main', current);
        } catch {
            if (current()) notify('Could not load your profile. Please try again.');
        }
    }

    async updateProfile(form, profile, current) {
        const button = form.querySelector('[type="submit"]');
        if (button.disabled) return;
        button.disabled = true;
        try {
            const response = await this.save(profile);
            if (response && current()) notify('Your profile has been updated.', true);
        } catch {
            if (current()) notify('Could not save your profile. Check the fields and try again.');
        } finally {
            button.disabled = false;
        }
    }
}

export const profileService = new ProfileService();
