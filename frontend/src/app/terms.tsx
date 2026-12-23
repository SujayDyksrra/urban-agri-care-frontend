import { StyleSheet, Text, View } from 'react-native';
import { Card, Page, ui } from '../components/Ui';
import { TERMS_CONTACT, TERMS_VERSION, termsSections } from '../data/terms';
import { t } from '../i18n';
import { L } from '../services/insight/text';
import { font, theme, type, lineHeight, themed } from '../theme';
import { useThemeVersion } from '../useThemeVersion';
import { formatDate } from '../utils/dates';

/** What the app does with the user's data, in plain words. Opened from Settings and from the welcome steps. */
export default function Terms() {
  useThemeVersion();
  return <Page title="Terms and privacy" back>
    <Card>
      {termsSections.map((section, i) => <View key={section.title[0]} style={i ? s.section : null}>
        <Text style={ui.serifMedium}>{L(...section.title)}</Text>
        <Text style={s.body}>{L(...section.body)}</Text>
      </View>)}
      <Text style={s.meta}>{t('Contact: {who}', { who: TERMS_CONTACT })}</Text>
      <Text style={s.meta}>{t('Updated {date}', { date: formatDate(`${TERMS_VERSION}T00:00:00`) })}</Text>
    </Card>
  </Page>;
}

const s = themed(() => StyleSheet.create({
  section: { marginTop: 16, paddingTop: 16, borderTopWidth: 1, borderColor: theme.border },
  body: { color: theme.text, fontFamily: font.regular, fontSize: type.body, lineHeight: lineHeight(type.body), marginTop: 6 },
  meta: { color: theme.muted, fontFamily: font.regular, fontSize: type.small, marginTop: 16 },
}));
