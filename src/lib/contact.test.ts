import { describe, expect, it } from 'vitest';
import {
  CONTACT_DISPLAYS,
  CONTACT_DISPLAY_LABELS,
  contactDisplayFromShowContact,
  directoryContact,
  directoryContactFor,
  isContactDisplay,
  showContactFor,
  toContactDisplay,
} from './contact';

describe('directoryContact', () => {
  it('prefers the public email and phone', () => {
    expect(
      directoryContact({
        publicEmail: 'shop@example.com',
        publicPhone: '(314) 555-0100',
        privateEmail: 'me@example.com',
        privatePhone: '(314) 555-0199',
      }),
    ).toEqual({ email: 'shop@example.com', phone: '(314) 555-0100' });
  });

  it('falls back to the private ones when public is blank', () => {
    expect(
      directoryContact({
        publicEmail: '  ',
        publicPhone: '',
        privateEmail: 'me@example.com',
        privatePhone: '(314) 555-0199',
      }),
    ).toEqual({ email: 'me@example.com', phone: '(314) 555-0199' });
  });

  it('falls back per field', () => {
    expect(
      directoryContact({
        publicEmail: 'shop@example.com',
        privateEmail: 'me@example.com',
        privatePhone: '(314) 555-0199',
      }),
    ).toEqual({ email: 'shop@example.com', phone: '(314) 555-0199' });
    expect(
      directoryContact({ publicPhone: '314-555-0100', privateEmail: 'me@example.com' }),
    ).toEqual({ email: 'me@example.com', phone: '314-555-0100' });
  });

  it('handles nulls and trims', () => {
    expect(
      directoryContact({
        publicEmail: null,
        publicPhone: null,
        privateEmail: ' me@example.com ',
        privatePhone: null,
      }),
    ).toEqual({ email: 'me@example.com', phone: '' });
    expect(directoryContact({})).toEqual({ email: '', phone: '' });
  });
});

describe('directoryContactFor', () => {
  const full = {
    publicEmail: 'shop@example.com',
    publicPhone: '',
    privateEmail: 'me@example.com',
    privatePhone: '(314) 555-0199',
  };

  it('shows only the chosen channel', () => {
    expect(directoryContactFor('phone', full)).toEqual({ phone: '(314) 555-0199', email: '' });
    expect(directoryContactFor('email', full)).toEqual({ phone: '', email: 'shop@example.com' });
  });

  it('shows both, each with its own fallback', () => {
    expect(directoryContactFor('both', full)).toEqual({
      phone: '(314) 555-0199',
      email: 'shop@example.com',
    });
  });

  it('shows nothing for neither', () => {
    expect(directoryContactFor('none', full)).toEqual({ phone: '', email: '' });
  });

  it('leaves a chosen channel blank when nothing is on file', () => {
    expect(directoryContactFor('phone', { privateEmail: 'me@example.com' })).toEqual({
      phone: '',
      email: '',
    });
    expect(directoryContactFor('both', { publicPhone: '314-555-0100' })).toEqual({
      phone: '314-555-0100',
      email: '',
    });
  });
});

describe('contact display values', () => {
  it('maps the old yes or no both ways', () => {
    expect(contactDisplayFromShowContact(true)).toBe('both');
    expect(contactDisplayFromShowContact(false)).toBe('none');
    expect(showContactFor('none')).toBe(false);
    for (const d of ['phone', 'email', 'both'] as const) expect(showContactFor(d)).toBe(true);
  });

  it('treats unknown stored values as none', () => {
    expect(toContactDisplay('phone')).toBe('phone');
    expect(toContactDisplay('fax')).toBe('none');
    expect(toContactDisplay(null)).toBe('none');
    expect(isContactDisplay('both')).toBe(true);
    expect(isContactDisplay('Both')).toBe(false);
  });

  it('has a label for every choice', () => {
    for (const d of CONTACT_DISPLAYS) expect(CONTACT_DISPLAY_LABELS[d]).toBeTruthy();
  });
});
