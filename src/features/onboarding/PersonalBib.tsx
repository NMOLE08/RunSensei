import { useEffect, useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { getLocalAccount } from '@/application/localAccount';
import { useAuth } from '@/features/auth/AuthProvider';

export function PersonalBib() {
  const { user } = useAuth();
  return user ? <RunnerBib key={user.id} owner={user.id} /> : null;
}

function RunnerBib({ owner }: { owner: string }) {
  const [name, setName] = useState('');
  const [width, setWidth] = useState(0);
  // Derive a repeatable three-digit number from the random account UUID.
  const number = 100 + (parseInt(owner.slice(0, 8), 16) || 0) % 900;

  useEffect(() => {
    let active = true;
    void getLocalAccount(owner).then(account => {
      if (active) setName(account?.displayName?.trim().split(/\s+/)[0] || 'Runner');
    }).catch(() => {
      if (active) setName('Runner');
    });
    return () => { active = false; };
  }, [owner]);

  return (
    <View accessible accessibilityRole="image" accessibilityLabel={`Torto race bib, ${name}, number ${number}`}
      onLayout={event => setWidth(event.nativeEvent.layout.width)} style={styles.bib}>
      <Image source={require('../../../assets/images/torto-race-bib.png')} style={styles.art} />
      {/* Android requires a positive font size, including before the first layout. */}
      {width > 0 && (
        <>
          {name ? (
            <View style={styles.name}>
              <Text adjustsFontSizeToFit numberOfLines={1} allowFontScaling={false}
                style={[styles.print, { fontSize: width * 0.22 }]}>{name.toUpperCase()}</Text>
            </View>
          ) : null}
          <View style={styles.number}>
            <Text adjustsFontSizeToFit numberOfLines={1} allowFontScaling={false}
              style={[styles.print, { fontSize: width * 0.098 }]}>{number}</Text>
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  art: { position: 'absolute', width: '100%', height: '100%' },
  bib: { width: '100%', maxWidth: 440, alignSelf: 'center', aspectRatio: 1.5, borderRadius: 16, overflow: 'hidden' },
  name: { position: 'absolute', top: '24%', height: '46%', left: '6%', right: '6%', justifyContent: 'center' },
  number: { position: 'absolute', top: '71.5%', height: '16%', left: '39%', right: '39%', justifyContent: 'center' },
  print: { color: '#141210', fontWeight: '900', textAlign: 'center', includeFontPadding: false },
});
