import { useState } from 'react';
import { Image, StyleSheet, Text, TextInput, View } from 'react-native';
import { guideImage } from '../data/guideImages';
import { t } from '../i18n';
import { L } from '../services/insight/text';
import { cropName, otherPlantText, readPlantName, scanCrops, suggestCrops, type CropAnswer, type ScanCrop } from '../services/plants/crops';
import { font, lineHeight, shadow, theme, themed, type } from '../theme';
import { FadeIn, PressScale } from './Motion';
import { Button, Icon } from './Ui';

/**
 * "Which plant is this?", asked after the photo. Tap a photo, type a name (English or Malay) or say Not sure.
 * `likely` puts the best guesses first when the AI already looked and could not tell; "Not sure" then means best guess.
 */
export default function PlantQuestion({ likely = [], recent = [], again = false, onAnswer, onName }: { likely?: ScanCrop[]; /** Plants scanned before, newest first. */ recent?: ScanCrop[]; again?: boolean; onAnswer: (crop: CropAnswer) => void; /** Name a plant the AI can't diagnose, with Pl@ntNet. */ onName: () => void }) {
  const [typed, setTyped] = useState('');
  const [other, setOther] = useState('');
  const matches = suggestCrops(typed);
  const order = [...new Set([...likely, ...recent, ...scanCrops])];
  const shown = matches.length ? matches : order;
  const submit = () => {
    const read = readPlantName(typed);
    if (read.kind === 'crop') onAnswer(read.crop);
    else if (read.kind === 'other') setOther(read.name);
  };
  return <FadeIn>
    <Text style={s.title} accessibilityRole="header">{again ? L('We could not tell which plant this is', 'Kami tidak pasti ini pokok apa') : L('Which plant is this?', 'Ini pokok apa?')}</Text>
    <Text style={s.sub}>{again
      ? L('Pick the one that looks closest. The most likely ones come first.', 'Pilih yang paling serupa. Yang paling mungkin didahulukan.')
      : L('One tap helps us give a better answer. "Not sure" is fine too.', 'Satu ketikan membantu kami beri jawapan yang lebih baik. "Tidak pasti" pun boleh.')}</Text>
    {other ? <View style={s.other}>
      <View style={s.otherHead}><Icon name="information-circle-outline" size={20} color={theme.warning} /><Text style={s.otherText}>{otherPlantText(other)}</Text></View>
      <Button label={L('Name this plant from the photo', 'Namakan pokok ini daripada gambar')} icon="leaf-outline" onPress={onName} />
      <Button label={L('It is one of the plants below', 'Ia salah satu pokok di bawah')} icon="chevron-down" outline onPress={() => { setOther(''); setTyped(''); }} />
    </View> : null}
    <View style={s.grid}>
      {shown.map((crop) => <View key={crop} style={s.cell}><PressScale accessibilityRole="button" accessibilityLabel={t(cropName(crop))} scaleTo={0.96} onPress={() => onAnswer(crop)} style={[s.tile, likely.includes(crop) && { borderColor: theme.primary }]}>
        <Image source={guideImage(`${crop}___healthy`)} style={s.photo} />
        <Text style={s.name} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{t(cropName(crop))}</Text>
      </PressScale></View>)}
      {matches.length ? null : <View style={s.cell}><PressScale accessibilityRole="button" scaleTo={0.96} onPress={() => onAnswer('unknown')} style={s.tile}>
        <View style={[s.photo, s.unsure]}><Icon name="help" size={34} /></View>
        <Text style={s.name} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{again ? L('Best guess', 'Teka sahaja') : L('Not sure', 'Tidak pasti')}</Text>
      </PressScale></View>}
    </View>
    <View style={s.field}>
      <Icon name="create-outline" size={18} color={theme.muted} />
      <TextInput value={typed} onChangeText={(value) => { setTyped(value); setOther(''); }} onSubmitEditing={submit} returnKeyType="done" autoCorrect={false} maxLength={40}
        placeholder={L('Or type the plant name, e.g. cili', 'Atau taip nama pokok, cth. cili')} placeholderTextColor={theme.muted} accessibilityLabel={L('Plant name', 'Nama pokok')} style={s.input} />
      {typed.trim() ? <PressScale accessibilityRole="button" accessibilityLabel={L('Use this name', 'Guna nama ini')} onPress={submit} style={s.go}><Icon name="arrow-forward" size={18} color="#fff" /></PressScale> : null}
    </View>
  </FadeIn>;
}

const s = themed(() => StyleSheet.create({
  title: { fontFamily: font.bold, fontSize: type.display, letterSpacing: -0.3, color: theme.text },
  sub: { fontFamily: font.regular, fontSize: type.body, lineHeight: lineHeight(type.body), color: theme.muted, marginTop: 2, marginBottom: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 12 },
  cell: { width: '31%', flexGrow: 1, maxWidth: '48%' },
  tile: { padding: 6, borderRadius: 18, borderWidth: 2, borderColor: theme.surface, backgroundColor: theme.surface, ...shadow },
  photo: { width: '100%', height: 84, borderRadius: 13, backgroundColor: theme.primarySoft },
  unsure: { alignItems: 'center', justifyContent: 'center' },
  name: { fontFamily: font.semibold, fontSize: type.small, color: theme.text, textAlign: 'center', paddingVertical: 6 },
  field: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 50, borderRadius: 16, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.surface, paddingLeft: 14, paddingRight: 6, marginBottom: 14 },
  input: { flex: 1, fontFamily: font.regular, fontSize: type.body, color: theme.text, paddingVertical: 10, outlineWidth: 0 },
  go: { width: 38, height: 38, borderRadius: 12, backgroundColor: theme.primary, alignItems: 'center', justifyContent: 'center' },
  other: { backgroundColor: theme.warningSoft, borderRadius: 18, padding: 14, marginBottom: 14, gap: 4 },
  otherHead: { flexDirection: 'row', gap: 10, marginBottom: 8 },
  otherText: { flex: 1, fontFamily: font.regular, fontSize: type.body, lineHeight: lineHeight(type.body), color: theme.text },
}));
