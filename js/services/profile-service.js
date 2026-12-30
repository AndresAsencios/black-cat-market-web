import { notify, templateBuilder } from '../template-builder.js';
import { userService } from './user-service.js';

class ProfileService {
    async loadProfile(current) {
        try {
            const response = await userService.protectedRequest('get', '/profile');
            if (response && current()) templateBuilder.build('profile', response.data, 'main', current);
        } catch {
            if (current()) notify('Could not load your profile. Please try again.');
        }
    }

    async updateProfile(profile, current) {
        const button = document.querySelector('#content button');
        if (button.disabled) return;
        button.disabled = true;
        try {
            const response = await userService.protectedRequest('put', '/profile', profile);
            if (response && current()) notify('Your profile has been updated.', true);
        } catch {
            if (current()) notify('Could not save your profile. Check the fields and try again.');
        } finally {
            button.disabled = false;
        }
    }
}

export const profileService = new ProfileService();
