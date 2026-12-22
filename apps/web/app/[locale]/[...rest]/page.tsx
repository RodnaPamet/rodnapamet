import { notFound } from 'next/navigation';

/** Every address that nothing else answers, so that "not found" has our look and language. */
export default function Page() {
  notFound();
}
