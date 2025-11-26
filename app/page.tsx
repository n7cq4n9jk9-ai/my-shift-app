"use client";

import { useState, useEffect } from "react";
import { supabase } from "../utils/supabase"; // さっき作った接続ツールを読み込み

// --- データベースに合わせたデータ型 ---
// データベースの項目名(snake_case)に合わせます
type Shift = {
  id?: number;
  date_str: string; // "2025-11-27" のような文字列で保存
  start_time: string;
  end_time: string;
  break_time: number;
  has_transport: boolean;
  has_meal: boolean;
};

export default function Home() {
  // --- 設定 ---
  const HOURLY_WAGE = 1200;
  const TRANSPORT_COST = 500;
  const MEAL_COST = 200;
  const WALL_LIMIT = 1030000;
  const CURRENT_EARNINGS = 850000;

  // --- 状態管理 ---
  const [date] = useState(new Date());
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [loading, setLoading] = useState(true); // 読み込み中かどうか

  // 編集用
  const [editingDay, setEditingDay] = useState<number | null>(null);
  const [tempStart, setTempStart] = useState("17:00");
  const [tempEnd, setTempEnd] = useState("23:00");
  const [tempBreak, setTempBreak] = useState(0);
  const [tempTransport, setTempTransport] = useState(true);
  const [tempMeal, setTempMeal] = useState(false);

  const year = date.getFullYear();
  const month = date.getMonth(); // 0始まり (11月なら10)

  // --- 🟢 追加機能: 起動時にデータを取得する ---
  useEffect(() => {
    fetchShifts();
  }, []);

  const fetchShifts = async () => {
    setLoading(true);
    // データベースからシフトを全取得
    const { data, error } = await supabase.from("shifts").select("*");
    
    if (error) {
      console.error("読み込みエラー:", error);
    } else {
      // 日付順に並び替えてセット
      setShifts(data || []);
    }
    setLoading(false);
  };

  // --- 計算ロジック (DBの型に合わせて微修正) ---
  const calculateDailySalary = (shift: Shift) => {
    const toHour = (timeStr: string) => {
      const [h, m] = timeStr.split(":").map(Number);
      return h + m / 60;
    };
    
    let start = toHour(shift.start_time);
    let end = toHour(shift.end_time);
    if (end < start) end += 24;

    let totalWorkHours = end - start - (shift.break_time / 60);
    if (totalWorkHours < 0) totalWorkHours = 0;

    let baseSalary = totalWorkHours * HOURLY_WAGE;
    let overtimePay = 0;
    if (totalWorkHours > 8) {
      overtimePay = (totalWorkHours - 8) * HOURLY_WAGE * 0.25;
    }

    const nightStart = 22;
    const nightEnd = 29;
    const overlapStart = Math.max(start, nightStart);
    const overlapEnd = Math.min(end, nightEnd);
    let nightHours = overlapEnd - overlapStart;
    if (nightHours < 0) nightHours = 0;
    const nightPay = nightHours * HOURLY_WAGE * 0.25;

    const transport = shift.has_transport ? TRANSPORT_COST : 0;
    const mealDeduction = shift.has_meal ? MEAL_COST : 0;

    return Math.floor(baseSalary + overtimePay + nightPay + transport - mealDeduction);
  };

  const monthlySalary = shifts.reduce((sum, shift) => sum + calculateDailySalary(shift), 0);
  const totalYearlyEarnings = CURRENT_EARNINGS + monthlySalary;
  const wallProgress = Math.min(100, (totalYearlyEarnings / WALL_LIMIT) * 100);

  // --- 🟢 追加機能: 保存処理 (データベースへ送信) ---
  const saveShift = async () => {
    if (!editingDay) return;

    // 保存する日付文字列を作る (例: "2025-11-27")
    const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(editingDay).padStart(2, '0')}`;

    const newShiftData = {
      date_str: dateStr,
      start_time: tempStart,
      end_time: tempEnd,
      break_time: tempBreak,
      has_transport: tempTransport,
      has_meal: tempMeal
    };

    // 1. まず、その日のデータが既にあるか探す
    const existingShift = shifts.find(s => s.date_str === dateStr);

    if (existingShift) {
      // 更新 (Update)
      await supabase.from("shifts").update(newShiftData).eq("id", existingShift.id);
    } else {
      // 新規作成 (Insert)
      await supabase.from("shifts").insert([newShiftData]);
    }

    // 画面を最新にするために読み込み直す
    await fetchShifts();
    setEditingDay(null);
  };

  // --- 🟢 追加機能: 削除処理 ---
  const deleteShift = async () => {
    if (!editingDay) return;
    const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(editingDay).padStart(2, '0')}`;
    
    // データベースから削除
    await supabase.from("shifts").delete().eq("date_str", dateStr);
    
    await fetchShifts();
    setEditingDay(null);
  };

  // カレンダー用配列
  const lastDate = new Date(year, month + 1, 0).getDate();
  const firstDayIndex = new Date(year, month, 1).getDay();
  const days = Array(firstDayIndex).fill(null).concat([...Array(lastDate)].map((_, i) => i + 1));

  return (
    <div style={{ padding: "20px", maxWidth: "500px", margin: "0 auto", fontFamily: "sans-serif", paddingBottom: "100px" }}>
      
      {/* 扶養の壁バー */}
      <div style={{ marginBottom: "20px", padding: "15px", backgroundColor: "#fff3e0", borderRadius: "10px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: "12px", color: "#e65100" }}>
          <span>年収累計: ¥{totalYearlyEarnings.toLocaleString()}</span>
          <span>残り: <strong>¥{(WALL_LIMIT - totalYearlyEarnings).toLocaleString()}</strong></span>
        </div>
        <div style={{ width: "100%", height: "10px", backgroundColor: "#eee", borderRadius: "5px", marginTop: "5px" }}>
          <div style={{ width: `${wallProgress}%`, height: "100%", backgroundColor: wallProgress > 90 ? "#ff1744" : "#ff9800" }}></div>
        </div>
      </div>

      <div style={{ backgroundColor: "#e3f2fd", padding: "15px", borderRadius: "10px", marginBottom: "20px" }}>
        <h2 style={{ margin: 0, fontSize: "14px", color: "#1565c0" }}>💰 今月の見込み給与</h2>
        <div style={{ fontSize: "32px", fontWeight: "bold", color: "#0d47a1", textAlign: "right" }}>
          {loading ? "計算中..." : `¥ ${monthlySalary.toLocaleString()}`}
        </div>
      </div>

      <h1 style={{ fontSize: "20px" }}>📅 {year}年 {month + 1}月</h1>

      {/* 入力フォーム */}
      {editingDay !== null && (
        <div style={{ 
          border: "1px solid #ccc", padding: "20px", borderRadius: "12px", 
          backgroundColor: "#fff", position: "fixed", top: "50%", left: "50%", 
          transform: "translate(-50%, -50%)", boxShadow: "0 20px 50px rgba(0,0,0,0.3)", zIndex: 100, width: "320px" 
        }}>
          <h3>✏️ {month + 1}月{editingDay}日のシフト</h3>
          {/* 省略せずに実装 */}
          <div style={{ display: "flex", gap: "10px", marginBottom: "15px" }}>
            <input type="time" style={{ flex: 1, padding: "5px" }} value={tempStart} onChange={(e) => setTempStart(e.target.value)} />
            <span style={{ paddingTop: "5px" }}>〜</span>
            <input type="time" style={{ flex: 1, padding: "5px" }} value={tempEnd} onChange={(e) => setTempEnd(e.target.value)} />
          </div>
          <div style={{ marginBottom: "15px" }}>
             <label>休憩: </label>
             <select value={tempBreak} onChange={(e) => setTempBreak(Number(e.target.value))}>
               <option value={0}>なし</option>
               <option value={45}>45分</option>
               <option value={60}>1時間</option>
             </select>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: "8px", marginBottom: "20px" }}>
            <label><input type="checkbox" checked={tempTransport} onChange={(e) => setTempTransport(e.target.checked)} /> 交通費支給</label>
            <label><input type="checkbox" checked={tempMeal} onChange={(e) => setTempMeal(e.target.checked)} /> まかない利用</label>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between" }}>
            <button onClick={deleteShift} style={{ color: "red", background: "none", border: "none" }}>削除</button>
            <div style={{ display: "flex", gap: "10px" }}>
              <button onClick={() => setEditingDay(null)}>閉じる</button>
              <button onClick={saveShift} style={{ background: "#2196f3", color: "white", border: "none", padding: "8px 16px", borderRadius: "5px" }}>保存</button>
            </div>
          </div>
        </div>
      )}

      {/* カレンダー */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: "4px", marginTop: "10px" }}>
        {["日", "月", "火", "水", "木", "金", "土"].map((d, i) => (
          <div key={d} style={{ textAlign: "center", fontSize: "12px", color: i===0?"red":i===6?"blue":"#333" }}>{d}</div>
        ))}
        {days.map((d, i) => {
          // 日付文字列を作ってマッチングさせる
          const targetDateStr = d ? `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}` : "";
          const shift = shifts.find(s => s.date_str === targetDateStr);
          const dailyPay = shift ? calculateDailySalary(shift) : 0;

          return (
            <div
              key={i}
              onClick={() => { 
                if(d) { 
                  setEditingDay(d); 
                  if(shift){ 
                    setTempStart(shift.start_time); setTempEnd(shift.end_time); setTempBreak(shift.break_time); 
                    setTempTransport(shift.has_transport); setTempMeal(shift.has_meal);
                  } 
                } 
              }}
              style={{
                minHeight: "70px",
                border: "1px solid #eee",
                borderRadius: "6px",
                backgroundColor: shift ? "#e3f2fd" : (d ? "white" : "#fafafa"),
                cursor: d ? "pointer" : "default",
                fontSize: "12px", padding: "4px",
                display: "flex", flexDirection: "column", justifyContent: "space-between"
              }}
            >
              <div style={{ fontWeight: "bold" }}>{d}</div>
              {shift && (
                <>
                  <div style={{ fontSize: "10px", color: "#1565c0" }}>{shift.start_time}-{shift.end_time}</div>
                  <div style={{ fontSize: "10px", fontWeight: "bold", textAlign: "right" }}>¥{dailyPay.toLocaleString()}</div>
                </>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}