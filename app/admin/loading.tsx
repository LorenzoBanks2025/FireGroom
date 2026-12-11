import Preloader from '../../src/components/ui/Preloader.tsx';

export default function AdminLoading() {
  return (
    <Preloader
      label="Opening studio console"
      sublabel="Preparing the admin workspace."
    />
  );
}
