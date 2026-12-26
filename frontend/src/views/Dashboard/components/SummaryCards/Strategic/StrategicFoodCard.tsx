import { memo } from 'react';
import { UtensilsCrossed } from 'lucide-react';
import { formatBaht } from '@/utils/formatters';
import {
  Shimmer, getFoodStatus, BUDGET_RULES, LevelBadge, ruleEdge, CARD_TONES, RuleHero, RuleFooter,
} from '../helpers';
import { StrategicCardShell } from './StrategicCardShell';

interface FoodCardProps {
  foodDailyAvg: number;
  foodTotal: number;
  /** Food dated after today: in foodTotal, not in foodDailyAvg. */
  foodAhead?: number;
  /** Days foodDailyAvg was divided by (the days passed). */
  foodDays?: number;
  /** The period is still running: show how the daily average was worked out. */
  showAvgMath?: boolean;
  foodPercentage: number | string;
  foodPctOfIncome: number | string;
  foodWorkdayAvg: number;
  foodHolidayAvg: number;
  maxFoodDayAmount: number;
  showSkeleton?: boolean;
}

const tone = CARD_TONES.food;

export const StrategicFoodCard = memo(({
  foodDailyAvg,
  foodTotal,
  foodAhead = 0,
  foodDays = 1,
  showAvgMath = false,
  foodPercentage,
  foodPctOfIncome,
  foodWorkdayAvg,
  foodHolidayAvg,
  maxFoodDayAmount,
  showSkeleton
}: FoodCardProps) => {
  const { max } = BUDGET_RULES.food;
  const pctOfExpense = Number.parseFloat(String(foodPercentage)) || 0;
  const pctOfIncome  = Number.parseFloat(String(foodPctOfIncome)) || 0;
  const status = getFoodStatus(pctOfExpense);

  return (
    <StrategicCardShell
      icon={UtensilsCrossed}
      edgeClass={ruleEdge(status.level)}
      label="ค่าอาหาร"
      badge={!showSkeleton && <LevelBadge level={status.level} />}
      thresholdRow={!showSkeleton && <RuleFooter max={max} base="ของรายจ่าย" />}
    >
      {showSkeleton ? (
        <Shimmer className="h-8 w-28 my-1" />
      ) : (
        <RuleHero pct={pctOfExpense} base="ของรายจ่าย" amount={foodTotal} max={max} level={status.level} tone={tone}>
          <div className="flex items-center justify-between gap-2 text-[11px] text-ink-muted tabular-nums leading-none">
            <span>เฉลี่ย <span className="text-ink-soft font-semibold">{formatBaht(foodDailyAvg)}</span>/วัน</span>
            <span>ทำงาน {formatBaht(foodWorkdayAvg)} · หยุด {formatBaht(foodHolidayAvg)}</span>
          </div>
          <div className="flex items-center justify-between gap-2 text-[11px] text-ink-muted tabular-nums leading-none">
            {foodTotal > 0 ? (
              <>
                <span>{pctOfIncome.toFixed(1)}% ของรายรับ</span>
                <span>วันที่จ่ายมากสุด {formatBaht(maxFoodDayAmount)}</span>
              </>
            ) : <span>ไม่มีข้อมูลค่าอาหารในช่วงนี้</span>}
          </div>
          {showAvgMath && foodTotal > 0 && (
            <div className="text-[11px] text-ink-muted tabular-nums leading-none">
              = {formatBaht(foodDailyAvg * foodDays)} ÷ {foodDays} วันที่ผ่านไป
              {foodAhead > 0 && <> · ไม่นับที่ลงล่วงหน้า {formatBaht(foodAhead)}</>}
            </div>
          )}
        </RuleHero>
      )}
    </StrategicCardShell>
  );
});

StrategicFoodCard.displayName = 'StrategicFoodCard';
