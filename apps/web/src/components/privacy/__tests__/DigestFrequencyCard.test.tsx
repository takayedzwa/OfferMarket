import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { NextIntlClientProvider } from 'next-intl';
import enMessages from '@/messages/en';
import DigestFrequencyCard from '../DigestFrequencyCard';

const mockUpdateDigestFrequency = jest.fn().mockResolvedValue({});
const mockRefreshUser = jest.fn().mockResolvedValue(undefined);

jest.mock('@/lib/api', () => ({
  authApi: {
    updateDigestFrequency: (...args: unknown[]) => mockUpdateDigestFrequency(...args),
  },
}));

const mockUseAuth = {
  user: { id: 'user-1', role: 'WORKER', digestFrequency: 'AUTO' },
  refreshUser: mockRefreshUser,
};

jest.mock('@/contexts/AuthContext', () => ({
  useAuth: () => mockUseAuth,
}));

function renderWithIntl(ui: React.ReactElement) {
  return render(
    <NextIntlClientProvider locale="en" messages={enMessages}>
      {ui}
    </NextIntlClientProvider>,
  );
}

describe('DigestFrequencyCard', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders all four cadence options and saves the selected one', async () => {
    renderWithIntl(<DigestFrequencyCard />);

    expect(screen.getByDisplayValue('AUTO')).toBeChecked();
    expect(screen.getByDisplayValue('WEEKLY')).toBeInTheDocument();
    expect(screen.getByDisplayValue('MONTHLY')).toBeInTheDocument();
    expect(screen.getByDisplayValue('OFF')).toBeInTheDocument();

    fireEvent.click(screen.getByDisplayValue('MONTHLY'));
    fireEvent.click(screen.getByRole('button', { name: /save preferences/i }));

    await waitFor(() => {
      expect(mockUpdateDigestFrequency).toHaveBeenCalledWith('MONTHLY');
      expect(mockRefreshUser).toHaveBeenCalled();
    });
  });
});
