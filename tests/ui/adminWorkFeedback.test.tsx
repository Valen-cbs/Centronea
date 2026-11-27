/** @vitest-environment happy-dom */
import React from 'react';
import { act, render, screen, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { ConfigProvider, useConfig } from '../../src/contexts/ConfigContext.jsx';
import AdminWorkFeedback from '../../src/components/admin/AdminWorkFeedback.jsx';
import type { AdminWorkEntry } from '../../src/services/adminCommands.js';

const state = vi.hoisted(() => ({ entries: [] as AdminWorkEntry[], get: vi.fn(), toast: vi.fn() }));
vi.mock('../../src/lib/apiClient.js', () => ({ api: { get: state.get } }));
vi.mock('../../src/contexts/ToastContext.jsx', () => ({ useToast: () => ({ showToast: state.toast }) }));
vi.mock('../../src/hooks/useAdminWork.js', () => ({ useAdminWork: () => state.entries }));
vi.mock('../../src/services/adminWork.js', () => ({ adminWork: {} }));
vi.mock('../../src/services/catalogInvalidation.js', () => ({ invalidateCatalogCaches: vi.fn() }));
vi.mock('../../src/services/adminDataService.js', () => ({ updateCachedAdminConfig: vi.fn() }));

function Rate() {
  const { usdToArsRate, configMap } = useConfig();
  return <p>{String(usdToArsRate)}:{configMap.usd_to_ars_revision ?? '-'}</p>;
}

function Panel() {
  return <MemoryRouter><ConfigProvider><AdminWorkFeedback /><Rate /></ConfigProvider></MemoryRouter>;
}

const confirmation = (value: number, revision: string): AdminWorkEntry => ({
  id: revision, status: 'confirmed', command: { kind: 'rate', keys: ['dollar'], value }, createdAt: 0,
  receipt: { ok: true, value, revision, version: revision },
});

it('espera la revisión inicial y sólo proyecta una confirmación más nueva', async () => {
  localStorage.setItem('centronea_usd_to_ars_rate', '1700');
  let finish!: (value: unknown) => void;
  state.get.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  const view = render(<Panel />);
  await waitFor(() => expect(state.get).toHaveBeenCalledOnce());
  state.entries = [confirmation(1500, '1')];
  view.rerender(<Panel />);
  expect(screen.getByText('1700:-')).toBeDefined();

  await act(async () => finish({ usd_to_ars_rate: '1700', usd_to_ars_revision: '2', catalog_version: '2' }));
  expect(screen.getByText('1700:2')).toBeDefined();
  state.entries = [...state.entries, confirmation(1800, '3')];
  view.rerender(<Panel />);
  expect(screen.getByText('1800:3')).toBeDefined();
  expect(state.toast).not.toHaveBeenCalled();
});
