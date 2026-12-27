import { SafeAreaProvider } from 'react-native-safe-area-context';
import { WifiScreen } from './src/ui/WifiScreen';

export default function App() {
  return (
    <SafeAreaProvider>
      <WifiScreen />
    </SafeAreaProvider>
  );
}
