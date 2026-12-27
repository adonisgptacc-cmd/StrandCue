import { useEffect, useRef, type ComponentRef, type PropsWithChildren } from 'react';
import { toggleSelection } from './contracts';
import { Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import brandIcon from '../assets/brand/icon.png';

export const colors = {
  paper: '#FDF2E6',
  white: '#FFFFFF',
  ink: '#2C172A',
  quiet: '#6C5268',
  line: '#DDCEDA',
  sage: '#E8EDDF',
  accent: '#63295E',
  cue: '#F37368',
  error: '#8C2F39',
  edge: '#80627B',
} as const;
export const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.paper },
  content: { width: '100%', maxWidth: 680, alignSelf: 'center', padding: 24, paddingBottom: 40, gap: 20 },
  // Wraps so the tagline drops below the name at large text instead of being cut off.
  brand: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 12, gap: 16 },
  brandIdentity: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  brandMark: { width: 42, height: 42, borderRadius: 12 },
  logo: { fontSize: 24, fontWeight: '700', letterSpacing: -1, color: colors.ink },
  kicker: { fontSize: 11, letterSpacing: 2, textTransform: 'uppercase', fontWeight: '700', color: colors.quiet },
  // No fixed lineHeight on the text styles: a pixel line height does not
  // scale with the operating system's font size, so large-text and
  // magnification users would see clipped lines. The platform derives the
  // line height from the scaled font size instead.
  title: { fontSize: 36, fontWeight: '600', color: colors.ink },
  subtitle: { fontSize: 16, color: colors.quiet },
  card: { backgroundColor: colors.white, borderRadius: 20, padding: 22, borderWidth: 1, borderColor: colors.line, gap: 14 },
  heading: { fontSize: 20, fontWeight: '600', color: colors.ink },
  body: { fontSize: 15, color: colors.ink },
  label: { fontSize: 13, fontWeight: '600', color: colors.ink, marginBottom: 8 },
  input: { borderWidth: 1, borderColor: colors.edge, borderRadius: 12, padding: 14, fontSize: 16, minHeight: 48, color: colors.ink, backgroundColor: colors.paper },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  button: { minHeight: 48, minWidth: 44, paddingHorizontal: 20, paddingVertical: 14, borderRadius: 12, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  buttonText: { color: colors.white, fontSize: 15, fontWeight: '600' },
  secondary: { backgroundColor: colors.sage },
  pill: { paddingHorizontal: 14, paddingVertical: 12, minHeight: 48, borderRadius: 12, borderWidth: 1, borderColor: colors.line, justifyContent: 'center' },
  selected: { backgroundColor: colors.ink, borderColor: colors.ink },
  notice: { borderRadius: 12, padding: 14, backgroundColor: colors.sage },
  error: { color: colors.error, fontSize: 14 },
  divider: { height: 1, backgroundColor: colors.line },
});
/** `showTop` scrolls back up when it turns true, so what appears there is seen. */
export function Page({ children, showTop = false }: PropsWithChildren<{ showTop?: boolean }>) {
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  useEffect(() => { if (showTop) scroll.current?.scrollTo({ y: 0, animated: false }); }, [showTop]);
  return <ScrollView ref={scroll} style={styles.page} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
    <View style={styles.brand}>
      <View style={styles.brandIdentity}>
        <Image
          source={brandIcon}
          style={styles.brandMark}
          accessible={false}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        />
        <Text style={styles.logo}>strandcue<Text style={{color: colors.cue}}>•</Text></Text>
      </View>
      <Text style={styles.kicker}>YOUR HAIR RECORD</Text>
    </View>
    {children}
  </ScrollView>;
}
export function Button({title, onPress, secondary = false, disabled = false, accessibilityLabel = title}: {title: string; onPress: () => void; secondary?: boolean; disabled?: boolean; accessibilityLabel?: string}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} accessibilityState={{disabled}} onPress={onPress} disabled={disabled} style={[styles.button, secondary && styles.secondary, disabled && {opacity: 0.5}]}>
    <Text style={[styles.buttonText, secondary && {color: colors.ink}]}>{title}</Text>
  </Pressable>;
}
export function Field({label, ...props}: TextInputProps & {label: string}) {
  return <View><Text style={styles.label}>{label}</Text><TextInput accessibilityLabel={props.accessibilityLabel ?? label} placeholderTextColor={colors.quiet} style={styles.input} {...props}/></View>;
}
export function Choice({label, value, options, onChange, disabled = false, labels: shown = {}}: {label: string; value: string; options: readonly string[]; onChange: (value: string) => void; disabled?: boolean; labels?: Readonly<Record<string, string>>}) {
  return <View><Text style={styles.label}>{label}</Text><View accessibilityRole="radiogroup" accessibilityLabel={label} style={styles.row}>{options.map(option => {
    const shownText = shown[option] ?? option.replaceAll('-', ' ');
    return <Pressable key={option} accessibilityRole="radio" accessibilityLabel={`${label}: ${shownText}`} accessibilityState={{selected: value === option, disabled}} disabled={disabled} onPress={() => onChange(option)} style={[styles.pill, value === option && styles.selected]}>
      <Text style={[styles.body, value === option && {color: colors.white}]}>{shownText}</Text>
    </Pressable>;
  })}</View></View>;
}
export function MultiChoice({label, value, options, onChange, labels: shown = {}, disabled = false, toggle = toggleSelection, marked = false}: {marked?: boolean; label: string; value: string[]; options: readonly string[]; onChange: (value: string[]) => void; labels?: Readonly<Record<string, string>>; disabled?: boolean; toggle?: (value: string[], option: string) => string[]}) {
  return <View><Text style={styles.label}>{label} (choose all that apply)</Text><View accessibilityLabel={label} style={styles.row}>{options.map(option => {
    const shownText = shown[option] ?? option.replaceAll('-', ' ');
    return <Pressable key={option} accessibilityRole="checkbox" accessibilityLabel={`${label}: ${shownText}`} accessibilityState={{checked: value.includes(option), disabled}} disabled={disabled} onPress={() => onChange(toggle(value, option))} style={[styles.pill, value.includes(option) && styles.selected]}>
      <Text style={[styles.body, value.includes(option) && {color: colors.white}]}>{marked && value.includes(option) ? `✓ ${shownText}` : shownText}</Text>
    </Pressable>;
  })}</View></View>;
}

/** Human display for a stored fact value, shared by every My Hair view. */
export const display = (value: unknown): string => {
  if (value === null || value === undefined) return 'Not recorded';
  if (Array.isArray(value)) return value.map(display).join(', ');
  if (typeof value === 'object') return Object.entries(value).map(([k,v])=>`${k}: ${display(v)}`).join(' · ');
  return String(value).replaceAll('-', ' ');
};
/** Field key to heading text: every word capitalised, no raw snake/camel keys. */
export const fieldLabel = (value: string) => value.replace(/([A-Z])/g,' $1').replace(/^./,char=>char.toUpperCase());
