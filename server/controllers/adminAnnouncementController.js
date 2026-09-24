import { contentHandlers } from '../services/adminContentService.js';
import Announcement from '../models/Announcement.js';
import { listRecords } from '../utils/adminApi.js';

export function list(req, res) {
  return listRecords(req, res, Announcement, {
    filters: { category: 'category' },
    searchFields: ['title', 'message'],
  });
}

export const { details, create, update, remove } = contentHandlers(Announcement);
