import test from 'node:test';
import assert from 'node:assert/strict';
import Announcement from '../models/Announcement.js';
import Opportunity from '../models/Opportunity.js';
import Information from '../models/Information.js';
import { validateContent } from '../services/adminContentService.js';

for (const [Model, body] of [
  [Announcement, { title: ' Notice ', category: 'exam', message: ' Exam details ', isActive: true }],
  [Opportunity, { title: ' Internship ', type: 'internship', description: ' Apply now ', deadline: '2028-02-29', isActive: true }],
  [Information, { title: ' Guide ', category: 'registration_guide', content: ' Portal guide ', isActive: true }],
]) {
  test(Model.modelName + ' validates content fields without coercion or arbitrary updates', () => {
    const data = validateContent(Model, body);
    assert.equal(data.title, body.title.trim());
    for (const bad of [null, [], {}, { ...body, title: ' ' }, { ...body, title: {} }, { ...body, isActive: 'false' },
      { ...body, _id: 'injected' }, { ...body, $set: { isActive: true } }, { ...body, title: 'x'.repeat(101) },
      { ...body, [Model === Opportunity ? 'type' : 'category']: 'invalid' }]) {
      assert.throws(() => validateContent(Model, bad), { status: 400 });
    }
    const missing = { ...body }; delete missing.title;
    assert.throws(() => validateContent(Model, missing), { status: 400 });
    assert.deepEqual(validateContent(Model, { isActive: false }, true), { isActive: false });
    const field = Model === Announcement ? 'message' : Model === Opportunity ? 'description' : 'content';
    assert.throws(() => validateContent(Model, { [field]: 'x'.repeat(Model.schema.path(field).options.maxlength + 1) }, true), { status: 400 });
    if (Model === Opportunity) {
      assert.ok(data.deadline instanceof Date);
      for (const deadline of ['', null, 123, 'tomorrow', '2026-02-30', '2026-02-29', '2026-13-01', '2026-09-15T25:00:00Z']) {
        assert.throws(() => validateContent(Model, { deadline }, true), { status: 400 });
      }
    }
  });
}
