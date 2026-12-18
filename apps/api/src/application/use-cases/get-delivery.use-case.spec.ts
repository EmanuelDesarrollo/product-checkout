import { InMemoryDeliveryRepository } from '../../infrastructure/persistence/in-memory/in-memory-delivery.repository';
import { fail } from '../../shared/result';
import { aPendingDelivery } from '../../testing/fixtures';
import { unwrap } from '../../testing/unwrap';
import { GetDeliveryUseCase } from './get-delivery.use-case';

describe('GetDeliveryUseCase', () => {
  const useCase = new GetDeliveryUseCase(new InMemoryDeliveryRepository([aPendingDelivery()]));

  it('returns the delivery with its status', async () => {
    const delivery = unwrap(await useCase.execute('delivery-1'));

    expect(delivery.status).toBe('PENDING');
    expect(delivery.address.city).toBe('Bogotá');
  });

  it('fails when the delivery does not exist', async () => {
    expect(await useCase.execute('missing')).toEqual(fail('DELIVERY_NOT_FOUND'));
  });
});
