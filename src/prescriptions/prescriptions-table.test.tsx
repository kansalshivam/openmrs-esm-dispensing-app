import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useConfig } from '@openmrs/esm-framework';
import { usePrescriptionsTable } from '../medication-request/medication-request.resource';
import { type SimpleLocation } from '../types';
import PrescriptionsTable from './prescriptions-table.component';

vi.mock('../medication-request/medication-request.resource');
vi.mock('./prescription-expanded.component', () => ({ default: () => null }));

const mockUseConfig = vi.mocked(useConfig);
const mockUsePrescriptionsTable = vi.mocked(usePrescriptionsTable);

const outpatient: SimpleLocation = { id: 'outpatient', name: 'Outpatient', associatedPharmacyLocation: null };
const inpatient: SimpleLocation = { id: 'inpatient', name: 'Inpatient', associatedPharmacyLocation: null };

const lastRequestedOffset = () => mockUsePrescriptionsTable.mock.lastCall[4];

const renderTable = (locations: SimpleLocation[]) => (
  <PrescriptionsTable loadData debouncedSearchTerm="" status="ACTIVE" locations={locations} />
);

describe('PrescriptionsTable', () => {
  beforeEach(() => {
    mockUseConfig.mockReturnValue({ medicationRequestExpirationPeriodInDays: 90, refreshInterval: 10000 });
    // 25 prescriptions in total, 3 of them at the inpatient location
    mockUsePrescriptionsTable.mockImplementation(
      (_load, _endpoint, _status, pageSize, pageOffset, _term, locations) => {
        const total = locations.some((location) => location.id === 'inpatient') ? 3 : 25;
        const length = Math.max(0, Math.min(pageSize, total - pageOffset));
        return {
          prescriptionsTableRows: Array.from({ length }, (_, i) => ({
            id: `prescription-${pageOffset + i}`,
            created: '2026-12-01T10:00:00.000+0000',
            patient: { name: 'John Doe', uuid: 'patient-uuid' },
            drugs: `Drug ${pageOffset + i + 1}`,
            lastDispenser: null,
            prescriber: 'Dr. Smith',
            status: 'active',
            location: null,
          })),
          error: undefined,
          isLoading: false,
          totalOrders: total,
        };
      },
    );
  });

  it('goes back to the first page when the location filter changes', async () => {
    const user = userEvent.setup();
    const { rerender } = render(renderTable([]));

    await user.click(screen.getByRole('button', { name: /next page/i }));
    await user.click(screen.getByRole('button', { name: /next page/i }));
    expect(lastRequestedOffset()).toBe(20);

    rerender(renderTable([inpatient]));

    expect(lastRequestedOffset()).toBe(0);
    expect(screen.getByText('Drug 1')).toBeInTheDocument();
    expect(screen.queryByText(/no prescriptions to display/i)).not.toBeInTheDocument();
  });

  it('stays on the current page when the same locations are passed again', async () => {
    const user = userEvent.setup();
    const { rerender } = render(renderTable([outpatient]));

    await user.click(screen.getByRole('button', { name: /next page/i }));
    rerender(renderTable([{ ...outpatient }]));

    expect(lastRequestedOffset()).toBe(10);
  });
});
