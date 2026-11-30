import { AppShell } from './AppShell';
import { JourneyProvider } from './JourneyProvider';

export default function App() {
  return (
    <JourneyProvider>
      <AppShell />
    </JourneyProvider>
  );
}
