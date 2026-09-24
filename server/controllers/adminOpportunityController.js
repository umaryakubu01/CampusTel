import { contentHandlers } from '../services/adminContentService.js';
import Opportunity from '../models/Opportunity.js';
import { listRecords } from '../utils/adminApi.js';

export function list(req, res) {
  return listRecords(req, res, Opportunity, {
    filters: { type: 'type' },
    searchFields: ['title', 'description'],
  });
}

export const { details, create, update, remove } = contentHandlers(Opportunity);
