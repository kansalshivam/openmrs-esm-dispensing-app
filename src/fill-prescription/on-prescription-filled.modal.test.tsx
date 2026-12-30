import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useConfig, useSession } from '@openmrs/esm-framework';
import {
  updateMedicationRequestFulfillerStatus,
  usePrescriptionDetails,
} from '../medication-request/medication-request.resource';
import { saveMedicationDispense, useProviders } from '../medication-dispense/medication-dispense.resource';
import type * as MedicationDispenseResource from '../medication-dispense/medication-dispense.resource';
import { type MedicationRequestBundle, MedicationRequestFulfillerStatus } from '../types';
import OnPrescriptionFilledModal from './on-prescription-filled.modal';

vi.mock('../medication-request/medication-request.resource');
vi.mock('react-i18next', async (importOriginal) => ({ ...(await importOriginal<object>()), Trans: () => null }));
vi.mock('../medication-dispense/medication-dispense.resource', async (importOriginal) => ({
  ...(await importOriginal<typeof MedicationDispenseResource>()),
  saveMedicationDispense: vi.fn(),
  useProviders: vi.fn(),
}));

const mockSave = vi.mocked(saveMedicationDispense);
const mockUpdateStatus = vi.mocked(updateMedicationRequestFulfillerStatus);

const bundle = (numberOfRepeatsAllowed?: number) =>
  ({
    request: {
      resourceType: 'MedicationRequest',
      id: 'order-uuid',
      status: 'active',
      medicationReference: { reference: 'Medication/aspirin-uuid', display: 'Aspirin 81mg' },
      subject: { reference: 'Patient/patient-uuid' },
      requester: { display: 'Dr. Smith' },
      dosageInstruction: [
        {
          text: '',
          timing: { code: { text: 'Daily' }, repeat: { duration: 5, durationUnit: 'd' } },
          route: { text: 'Oral' },
          doseAndRate: [{ doseQuantity: { value: 1, unit: 'Tablet', code: 'tablet' } }],
        },
      ],
      dispenseRequest: { quantity: { value: 30, unit: 'Tablet', code: 'tablet' }, numberOfRepeatsAllowed },
    },
    dispenses: [],
  }) as unknown as MedicationRequestBundle;

const dispenseAll = async (request: MedicationRequestBundle) => {
  vi.mocked(usePrescriptionDetails).mockReturnValue({
    medicationRequestBundles: [request],
    prescriptionDate: new Date(),
    isLoading: false,
  } as unknown as ReturnType<typeof usePrescriptionDetails>);
  const close = vi.fn();
  render(<OnPrescriptionFilledModal patient={{ id: 'patient-uuid' }} encounterUuid="enc" close={close} />);
  await userEvent.setup().click(screen.getByRole('button', { name: /dispense all prescriptions/i }));
  await waitFor(() => expect(close).toHaveBeenCalled());
};

describe('OnPrescriptionFilledModal', () => {
  beforeEach(() => {
    vi.mocked(useConfig).mockReturnValue({ dispenserProviderRoles: [] });
    vi.mocked(useSession).mockReturnValue({
      currentProvider: { uuid: 'provider-uuid' },
      sessionLocation: { uuid: 'pharmacy-uuid' },
    } as ReturnType<typeof useSession>);
    vi.mocked(useProviders).mockReturnValue([]);
    mockSave.mockResolvedValue({ ok: true, status: 201 } as never);
    mockUpdateStatus.mockResolvedValue({ ok: true } as never);
  });

  it('completes an order with 0 refills', async () => {
    await dispenseAll(bundle(0));
    expect(mockUpdateStatus).toHaveBeenCalledWith('order-uuid', MedicationRequestFulfillerStatus.completed);
  });

  it('completes an order without a number of refills', async () => {
    await dispenseAll(bundle(undefined));
    expect(mockUpdateStatus).toHaveBeenCalledWith('order-uuid', MedicationRequestFulfillerStatus.completed);
  });

  it('leaves an order with refills open', async () => {
    await dispenseAll(bundle(2));
    expect(mockSave).toHaveBeenCalled();
    expect(mockUpdateStatus).not.toHaveBeenCalled();
  });
});
