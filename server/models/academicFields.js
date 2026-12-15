export const semesters = ['first', 'second'];
export const academicSession = {
  type: String, required: true,
  validate: { validator: value => /^\d{4}\/\d{4}$/.test(value)
    && Number(value.slice(5)) === Number(value.slice(0, 4)) + 1,
  message: 'Academic session must be consecutive years, e.g. 2026/2027.' },
};
export const level = { type: String, trim: true, match: /^[1-9]\d{1,3}$/, required: true };
