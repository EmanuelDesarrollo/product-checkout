import { mapProviderStatus } from './provider-status.mapper';

describe('mapProviderStatus', () => {
  it.each(['PENDING', 'APPROVED', 'DECLINED', 'VOIDED', 'ERROR'] as const)(
    'maps %s to the same domain status',
    (status) => {
      expect(mapProviderStatus(status)).toBe(status);
    },
  );

  it('maps an unknown status to ERROR', () => {
    expect(mapProviderStatus('SOMETHING_NEW')).toBe('ERROR');
  });
});
