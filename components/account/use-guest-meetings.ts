import { useState } from "react";
import { guestCount, moveGuestMeetings, useMeetings } from "@/lib/client/store/meetings";
import { notify } from "@/lib/client/store/notice";
import { useValue } from "@/lib/client/store/value";

/** Встречи, сделанные до входа. Сами в аккаунт не переезжают: это решает человек. */
export function useGuestMeetings() {
  useMeetings(); // открывает хранилище, если этого еще не сделала страница
  const count = useValue(guestCount);
  const [isMoving, setIsMoving] = useState(false);

  async function move() {
    setIsMoving(true);
    if (await moveGuestMeetings()) notify("Встречи теперь в аккаунте");
    setIsMoving(false);
  }

  return { count, isMoving, move };
}
