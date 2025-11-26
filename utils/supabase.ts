import { createClient } from '@supabase/supabase-js';

// 環境変数（.env.local）から鍵を読み込む
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

// アプリ全体で使う「接続用ツール」を作成してエクスポート
export const supabase = createClient(supabaseUrl, supabaseKey);