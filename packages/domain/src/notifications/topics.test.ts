import { describe, expect, it } from 'vitest';
import { kindsOf, NOTIFICATION_KINDS, NOTIFICATION_TOPICS, USUAL_PACES } from './topics.ts';

describe('the topics of notifications', () => {
  it('have every kind once', () => {
    const kinds = NOTIFICATION_TOPICS.flatMap(kindsOf);
    expect(kinds.sort()).toEqual([...NOTIFICATION_KINDS].sort());
    for (const topic of NOTIFICATION_TOPICS) expect(kindsOf(topic)).not.toEqual([]);
  });

  it('say what belongs to what a member has brought', () => {
    expect(kindsOf('items')).toContain('item_published');
    expect(kindsOf('items')).not.toContain('place_added');
  });

  it('comes once a day in a letter if nobody has asked for something else', () => {
    expect(USUAL_PACES).toEqual({ email: 'daily', push: 'at_once' });
  });
});
