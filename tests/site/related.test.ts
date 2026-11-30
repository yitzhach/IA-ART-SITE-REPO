// "Pieces like this": the closest works by collection, colours, tags, medium and size; available first.
import {describe, expect, it} from 'vitest';
import {related} from '../../worker/site/related';
import {work} from './fake-api';

describe('related', () => {
  const me = work(1, {collection: 'Abstract', palette: [{hex: '#1f3f7a', share: 9000}], tags: ['gold leaf']});
  it('ranks by what the works share, available ahead of sold, and drops works that share nothing', () => {
    const all = [
      me,
      work(2, {collection: 'Figurative', palette: [{hex: '#c8282d', share: 9000}], tags: [], medium: 'Oil', width: 90}),
      work(3, {collection: 'Abstract', palette: [{hex: '#1f3f7a', share: 9000}], tags: ['gold leaf'], status: 'sold'}),
      work(4, {collection: 'Abstract', palette: [{hex: '#1f3f7a', share: 9000}], tags: ['gold leaf']}),
      work(5, {collection: 'Abstract', palette: [{hex: '#f2d33a', share: 9000}], tags: []}),
      work(6, {collection: 'Abstract', images: []}),
    ];
    expect(related(me, all).map(w => w.slug)).toEqual(['work-4', 'work-3', 'work-5']);
  });
});
