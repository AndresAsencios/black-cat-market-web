import axios from 'axios';
import { templateBuilder } from './template-builder.js';

export const photos = axios
    .get('./images/products/photos.json', { timeout: 5000 })
    .then(({ data }) => new Set(data.filter(name => /^[\w-]+\.jpg$/i.test(name))))
    .catch(() => new Set());

export function showImageDetailForm(name, imageUrl) {
    templateBuilder.build('image-detail', { name, imageUrl }, 'login');
}
