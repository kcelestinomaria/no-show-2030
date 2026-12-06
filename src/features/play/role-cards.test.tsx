import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { options } from '../../content/options';
import { objectiveFor } from '../../model';
import { RoomCards, SECRET_AIM } from './Room';
import { buildTown } from './town';

describe('role cards: secret aims', () => {
  for (const option of options) {
    it(`${option.title}: every company has one secret aim, Scania and the Illuminator none`, () => {
      render(<RoomCards option={option} onBack={() => {}} />);
      const town = buildTown(option);
      const companies = new Set(town.missions.map((m) => m.decider));
      companies.delete('scania');
      const cards = screen.getAllByRole('listitem');
      const secret = cards.filter((c) => /secret:/i.test(c.textContent ?? ''));
      expect(secret).toHaveLength(companies.size);
      for (const id of companies) {
        const expected = SECRET_AIM[objectiveFor(id)];
        expect(secret.some((c) => c.textContent?.includes(expected))).toBe(true);
      }
      expect(
        within(screen.getByRole('heading', { name: 'Scania' }).closest('li')!).queryByText(
          /secret/i,
        ),
      ).toBeNull();
    });
  }
});
