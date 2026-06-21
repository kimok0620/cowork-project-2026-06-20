// Supabase Postgres 연결 (postgres.js)
// 풀러(Transaction 모드, 6543포트) 사용 시 prepare:false 필요
import postgres from "postgres";

let sql;

export function getSql(env) {
  if (!sql) {
    if (!env.DATABASE_URL) {
      throw new Error("DATABASE_URL secret 이 설정되지 않았습니다. `wrangler secret put DATABASE_URL` 로 등록하세요.");
    }
    sql = postgres(env.DATABASE_URL, {
      prepare: false,
      max: 5,
      idle_timeout: 20,
    });
  }
  return sql;
}
