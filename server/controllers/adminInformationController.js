import { contentHandlers } from '../services/adminContentService.js';
import Information from '../models/Information.js';
import { listRecords } from '../utils/adminApi.js';

export function list(req, res) {
  return listRecords(req, res, Information, {
    filters: { category: 'category' },
    searchFields: ['title', 'content'],
  });
}

export const { details, create, update, remove } = contentHandlers(Information, { singleton: true });
