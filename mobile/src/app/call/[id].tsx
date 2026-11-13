import { View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useCrew } from '../../data/store';
import { CallView } from '../../ui/CallView';

export default function CallScreen() {
  const { id, incoming } = useLocalSearchParams<{ id: string; incoming?: string }>();
  const bot = useCrew((s) => s.bots.find((b) => b.id === id));
  if (!bot) return <View style={{ flex: 1, backgroundColor: '#FFFFFF' }} />;
  return <CallView bot={bot} incoming={incoming === '1'} />;
}
