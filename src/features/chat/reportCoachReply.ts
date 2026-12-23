import { Alert } from 'react-native';
import { supabase } from '@/services/auth/supabase';

export function confirmCoachReplyReport(ownerId: string, source: 'text' | 'live', replyId: string, reply: string) {
  const text = reply.trim().slice(0, 6000);
  if (!text || !replyId || replyId.length > 120) return;
  Alert.alert(
    'Report coach reply?',
    'Torto will receive the selected reply text with your account so it can review the report.',
    [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Send report',
        onPress: () => {
          void (async () => {
            const { error } = await supabase.rpc('report_coach_reply', {
              p_expected_owner: ownerId,
              p_source: source,
              p_reply_id: replyId,
              p_reply_text: text,
            });
            if (error) throw error;
            Alert.alert('Report sent', 'Thanks for flagging this coach reply.');
          })().catch(() => Alert.alert('Could not send report', 'Try again later.'));
        },
      },
    ],
  );
}
