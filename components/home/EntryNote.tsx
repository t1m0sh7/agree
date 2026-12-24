import { DatePicker } from "@/components/ui/DatePicker";
import { Fold } from "@/components/ui/Fold";
import { MAX_DAY, MIN_DAY } from "@/lib/client/dates";

type Props = {
  date: string;
  isDateWrong: boolean;
  onDateChange: (date: string) => void;
  hasExample: boolean; // резюме готово: предлагать пример уже незачем
  isExampleOff: boolean;
  onExample: () => void;
};

/** Под полем: дата встречи, от которой считаются сроки, и пример для тех, кому нечего вставить. */
export function EntryNote({ date, isDateWrong, onDateChange, hasExample, isExampleOff, onExample }: Props) {
  return (
    <div className="entry-note arrive">
      <DatePicker
        id="meeting-date"
        label="Дата встречи"
        value={date}
        min={MIN_DAY}
        max={MAX_DAY}
        invalid={isDateWrong}
        onChange={onDateChange}
      />
      <Fold open={hasExample}>
        <button type="button" className="example-link" disabled={isExampleOff} onClick={onExample}>
          Попробовать на примере
        </button>
      </Fold>
    </div>
  );
}
