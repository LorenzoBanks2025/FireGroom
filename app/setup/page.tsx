import type { Metadata } from 'next';
import SetupWizard from '../../src/components/setup/SetupWizard.tsx';

export const metadata: Metadata = {
  title: 'Studio setup installer',
  robots: { index: false, follow: false },
};

export default function SetupPage() {
  return <SetupWizard />;
}
