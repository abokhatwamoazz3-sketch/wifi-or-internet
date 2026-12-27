import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Animated,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useColorScheme,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { describe, diagnose, summarize, type Place, type Run, type SiteCheck, type Verdict } from '../engine/diagnose';
import { checkSite, hostFrom, runTest } from '../net/measure';
import { Button } from './Button';
import { space, type, useTheme } from './theme';

const PLACES: { place: Place; label: string; hint: string; icon: 'location-outline' | 'wifi-outline' | 'cellular-outline' }[] = [
  { place: 'here', label: 'Test here', hint: 'Where the connection feels slow', icon: 'location-outline' },
  { place: 'router', label: 'Test next to the router', hint: 'Stand within a few steps of it, on Wi-Fi', icon: 'wifi-outline' },
  { place: 'mobile', label: 'Test on mobile data', hint: 'Turn Wi-Fi off first', icon: 'cellular-outline' },
];

export function WifiScreen() {
  const t = useTheme();
  const scheme = useColorScheme();
  const [runs, setRuns] = useState<Run[]>([]);
  const [site, setSite] = useState<SiteCheck | undefined>();
  const [siteInput, setSiteInput] = useState('');
  const [siteError, setSiteError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [step, setStep] = useState('');
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [reduceMotion, setReduceMotion] = useState(false);
  const appear = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => sub.remove();
  }, []);

  const conclude = (nextRuns: Run[], nextSite?: SiteCheck) => {
    const v = diagnose(nextRuns, nextSite);
    setVerdict(v);
    appear.setValue(reduceMotion ? 1 : 0);
    if (!reduceMotion) Animated.spring(appear, { toValue: 1, useNativeDriver: true, speed: 14, bounciness: 0 }).start();
    AccessibilityInfo.announceForAccessibility(`${v.headline}. ${v.because}`);
  };

  const test = async (place: Place) => {
    setBusy(place);
    try {
      const r = await runTest(place, setStep);
      const next = [...runs.filter((x) => x.place !== place), r];
      setRuns(next);
      conclude(next, site);
    } finally {
      setBusy(null);
      setStep('');
    }
  };

  const testSite = async () => {
    const host = hostFrom(siteInput);
    if (!host) {
      setSiteError('Type a website address, like example.com');
      return;
    }
    setSiteError(null);
    setBusy('site');
    setStep(`Timing ${host}`);
    try {
      const s = await checkSite(host);
      setSite(s);
      conclude(runs, s);
    } finally {
      setBusy(null);
      setStep('');
    }
  };

  const done = (p: Place) => runs.find((r) => r.place === p);

  return (
    <SafeAreaView style={[styles.flex, { backgroundColor: t.bg }]} edges={['top', 'left', 'right']}>
      <StatusBar style={scheme === 'light' ? 'dark' : 'light'} />
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Text style={[type.label, { color: t.accent }]}>WI-FI OR INTERNET?</Text>
          <Text style={[type.display, { color: t.text, marginTop: space.s }]} accessibilityRole="header">
            Why is it slow?
          </Text>
          <Text style={[type.body, { color: t.textDim, marginTop: space.s }]}>
            Test where it feels slow, then compare. It tells you whether it is your Wi-Fi, your internet line, your phone or one website.
          </Text>
          {Platform.OS === 'web' && (
            <Text style={[type.footnote, { color: t.danger, marginTop: space.s }]}>
              Web browsers block some of these tests, so results here are not reliable. Use the phone app.
            </Text>
          )}

          {verdict && (
            <Animated.View
              style={[
                styles.card,
                { backgroundColor: t.surface, borderColor: t.accent, marginTop: space.xl, opacity: appear },
                { transform: [{ translateY: reduceMotion ? 0 : appear.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }] },
              ]}
              accessibilityLiveRegion="polite"
            >
              <Text style={[type.title, { color: t.text }]} accessibilityRole="header">
                {verdict.headline}
              </Text>
              <Text style={[type.callout, { color: t.textDim, marginTop: space.s }]}>{verdict.because}</Text>
              {verdict.steps.map((s, i) => (
                <View key={s} style={[styles.row, { marginTop: space.m }]}>
                  <Text style={[type.headline, styles.num, { color: t.accent }]}>{i + 1}</Text>
                  <Text style={[type.callout, styles.flex, { color: t.text }]}>{s}</Text>
                </View>
              ))}
            </Animated.View>
          )}

          <Text style={[type.label, { color: t.textDim, marginTop: space.xl, marginBottom: space.s }]}>TESTS</Text>
          <View style={{ gap: space.s }}>
            {PLACES.map((p) => {
              const r = done(p.place);
              const suggested = verdict?.nextTest === p.place;
              return (
                <View key={p.place} style={[styles.card, styles.row, { backgroundColor: t.surface, borderColor: suggested ? t.accent : t.border }]}>
                  <Ionicons name={p.icon} size={22} color={suggested ? t.accent : t.textDim} />
                  <View style={styles.flex}>
                    <Text style={[type.headline, { color: t.text }]}>{p.label}</Text>
                    <Text style={[type.footnote, { color: t.textDim }]}>
                      {busy === p.place ? step : r ? `${describe(summarize(r))}${r.connection === 'cellular' ? ' on mobile data' : r.connection === 'wifi' ? ' on Wi-Fi' : ''}` : suggested ? `Next: ${p.hint.toLowerCase()}` : p.hint}
                    </Text>
                  </View>
                  {busy === p.place ? (
                    <ActivityIndicator color={t.accent} accessibilityLabel="Testing" />
                  ) : (
                    <Button
                      label={r ? 'Again' : 'Start'}
                      kind={suggested || (!r && p.place === 'here' && runs.length === 0) ? 'primary' : 'secondary'}
                      onPress={() => test(p.place)}
                      disabled={busy !== null}
                      hint={p.label}
                      reduceMotion={reduceMotion}
                    />
                  )}
                </View>
              );
            })}
          </View>

          <Text style={[type.label, { color: t.textDim, marginTop: space.xl, marginBottom: space.s }]}>CHECK A WEBSITE</Text>
          <View style={[styles.card, { backgroundColor: t.surface, borderColor: siteError ? t.danger : t.border }]}>
            <View style={styles.row}>
              <TextInput
                value={siteInput}
                onChangeText={(v) => {
                  setSiteInput(v);
                  if (siteError) setSiteError(null);
                }}
                onSubmitEditing={testSite}
                placeholder="example.com"
                placeholderTextColor={t.textDim}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
                returnKeyType="go"
                accessibilityLabel="Website to check"
                selectionColor={t.accent}
                style={[type.body, styles.flex, styles.input, { color: t.text, backgroundColor: t.surface2, borderColor: t.border }]}
              />
              {busy === 'site' ? (
                <ActivityIndicator color={t.accent} accessibilityLabel="Checking" />
              ) : (
                <Button label="Check" onPress={testSite} disabled={busy !== null || !siteInput.trim()} reduceMotion={reduceMotion} />
              )}
            </View>
            <Text style={[type.footnote, { color: siteError ? t.danger : t.textDim, marginTop: space.s }]}>
              {siteError ?? (site ? `${site.host}: ${site.timesMs.filter((x) => x !== null).length} of ${site.timesMs.length} tries answered` : 'If one app or site is slow, check it against the others.')}
            </Text>
          </View>

          <Text style={[type.footnote, { color: t.textDim, marginTop: space.xxl, textAlign: 'center' }]}>
            Each test times tiny requests to Google, Cloudflare and Apple and downloads 8 MB from Cloudflare. They see a visit from your internet address, like any website does; nothing else is sent. Free and open source.
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: space.xl, paddingBottom: space.xxxl },
  card: { padding: space.l, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.m },
  num: { width: 20, alignSelf: 'flex-start' },
  input: { minHeight: 44, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: space.m },
});
