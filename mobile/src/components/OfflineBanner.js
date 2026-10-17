import React from 'react';
import { Text, View } from 'react-native';
import { useNetwork } from '../providers/NetworkProvider';
import { useAppTheme } from '../theme/ThemeProvider';

export default function OfflineBanner() {
  const { online } = useNetwork();
  const C = useAppTheme().colors;

  if (online) return null;

  return (
    <View
      accessibilityRole="alert"
      style={{
        backgroundColor: C.warning + '22',
        borderBottomWidth: 1,
        borderBottomColor: C.warning,
        padding: 8,
        alignItems: 'center',
      }}
    >
      <Text style={{ fontSize: 10, fontWeight: '700', color: C.warning }}>
        OFFLINE · some actions may be unavailable · reconnect to sync
      </Text>
    </View>
  );
}
