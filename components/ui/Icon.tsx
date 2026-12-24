const PATHS = {
  new: "M4 6.5h11M4 11.5h16M4 16.5h8M18 15v5M15.5 17.5h5",
  history: "M4 12a8 8 0 1 0 2.6-5.9M4 4v4h4M12 8v4.5l3 1.8",
  tasks: "M4 6.5l1.5 1.5L8 5M4 13.5l1.5 1.5L8 12M12 7h8M12 14h8M4 19.5h16",
  account: "M12 11.5a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20c.6-4 3.4-5.8 7.5-5.8s6.9 1.8 7.5 5.8",
  team: "M9 11.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM3 19c.5-3.5 2.8-5 6-5s5.5 1.5 6 5M15.5 5a3.3 3.3 0 0 1 0 6.2M17.5 14.5c2 .6 3.2 2 3.5 4.5",
  bin: "M4.5 7h15M9 7V4.5h6V7M6.5 7l1 13h9l1-13M10 11v5M14 11v5",
  close: "M6.5 6.5l11 11M17.5 6.5l-11 11",
  back: "M20 12H5M11 6l-6 6 6 6",
  arrow: "M4 12h15M13 6l6 6-6 6",
  down: "M6 9l6 6 6-6",
  copy: "M9 9h10v11H9zM5 15V4h10",
  check: "M5 12.5l4.5 4.5L19 7.5",
  edit: "M5 19l.8-4L15.5 5.3a2 2 0 0 1 2.8 0l.4.4a2 2 0 0 1 0 2.8L9 18.2 5 19zM13.5 7.3l3.2 3.2",
  plus: "M12 5v14M5 12h14",
  clip: "M19.5 11.2l-7.6 7.6a4.6 4.6 0 0 1-6.5-6.5l7.9-7.9a3.1 3.1 0 0 1 4.4 4.4l-7.9 7.8a1.55 1.55 0 0 1-2.2-2.2l7.2-7.1",
  calendar: "M4.5 6h15v13.5h-15zM4.5 10.5h15M8.5 3.5V7M15.5 3.5V7",
  prev: "M14.5 6l-6 6 6 6",
  next: "M9.5 6l6 6-6 6",
  palette: "M12 3.5a8.5 8.5 0 1 0 0 17zM12 3.5a8.5 8.5 0 0 1 0 17M12 8.5h7.7M12 12h8.5M12 15.5h7.7",
};

export type IconName = keyof typeof PATHS;

export function Icon({ name }: { name: IconName }) {
  return (
    <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}
