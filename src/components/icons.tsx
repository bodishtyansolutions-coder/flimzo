/**
 * Flimza icon set: Phosphor Icons (github.com/phosphor-icons/react, MIT).
 * Exported under the names the app already uses, with one consistent style:
 * regular weight by default, "fill" when a component asks for a filled icon,
 * "bold" or "light" when it asks for a heavier or thinner stroke.
 * Uses the SSR build so icons work in server and client components alike.
 */
import type { CSSProperties } from "react";
import type { Icon as PhIcon, IconWeight } from "@phosphor-icons/react";
import {
  ArrowCounterClockwiseIcon,
  ArrowDownLeftIcon,
  ArrowLeftIcon,
  ArrowRightIcon,
  ArrowSquareOutIcon,
  ArrowUpRightIcon,
  BellIcon,
  BellRingingIcon,
  BookOpenIcon,
  BookmarkSimpleIcon,
  CaretDownIcon,
  CaretLeftIcon,
  CaretRightIcon,
  CaretUpIcon,
  ChartBarIcon,
  ChatCircleDotsIcon,
  ChatCircleIcon,
  ChatsIcon,
  CheckCircleIcon,
  CheckIcon,
  CircleNotchIcon,
  CoinsIcon,
  CompassIcon,
  CopyIcon,
  CreditCardIcon,
  CrownSimpleIcon,
  DeviceMobileIcon,
  DeviceTabletIcon,
  EnvelopeSimpleIcon,
  EyeIcon,
  EyeSlashIcon,
  FilmSlateIcon,
  FireIcon,
  GaugeIcon,
  GiftIcon,
  HeartIcon,
  HouseSimpleIcon,
  LifebuoyIcon,
  ListIcon,
  LockSimpleIcon,
  MagnifyingGlassIcon,
  MonitorIcon,
  PaperPlaneRightIcon,
  PauseIcon,
  PlayIcon,
  PlusIcon,
  PulseIcon,
  ReceiptIcon,
  ShareNetworkIcon,
  ShieldCheckIcon,
  ShieldIcon,
  SignOutIcon,
  SpeakerHighIcon,
  SpeakerSlashIcon,
  SquaresFourIcon,
  ThumbsDownIcon,
  ThumbsUpIcon,
  TrashIcon,
  UserIcon,
  UsersIcon,
  WarningIcon,
  XIcon,
  FlagIcon,
  DotsThreeIcon,
  ArrowBendUpLeftIcon,
  GearSixIcon,
  GlobeIcon,
  DownloadSimpleIcon,
  KeyIcon,
  BabyIcon,
  InfoIcon,
  SparkleIcon,
  BuildingsIcon,
  BriefcaseIcon,
  NewspaperIcon,
  PersonArmsSpreadIcon,
  ScalesIcon,
  ClockIcon,
  ClockCounterClockwiseIcon,
  LaptopIcon,
  WalletIcon,
  SubtitlesIcon,
  SmileyIcon,
  SkipForwardIcon,
  UserCircleIcon,
  UploadSimpleIcon,
  LinkSimpleIcon,
  CalendarBlankIcon,
  PencilSimpleIcon,
  RocketLaunchIcon,
  StarIcon,
  ArchiveIcon,
  DotsSixVerticalIcon,
  MegaphoneIcon,
  ImagesIcon,
  ListNumbersIcon,
  ChartLineUpIcon,
  TimerIcon,
  HandshakeIcon,
} from "@phosphor-icons/react/ssr";

export type IconProps = {
  size?: number | string;
  className?: string;
  strokeWidth?: number;
  fill?: string;
  weight?: IconWeight;
  style?: CSSProperties;
  "aria-hidden"?: boolean;
  "aria-label"?: string;
};

function wrap(C: PhIcon) {
  function FlimzaIcon({ size = 20, strokeWidth, fill, weight, ...rest }: IconProps) {
    const w: IconWeight =
      weight ?? (fill && fill !== "none" ? "fill" : strokeWidth && strokeWidth >= 2.1 ? "bold" : strokeWidth && strokeWidth <= 1.5 ? "light" : "regular");
    return <C size={size} weight={w} aria-hidden={rest["aria-label"] ? undefined : true} {...rest} />;
  }
  return FlimzaIcon;
}

export const Activity = wrap(PulseIcon);
export const AlertTriangle = wrap(WarningIcon);
export const ArrowDownLeft = wrap(ArrowDownLeftIcon);
export const ArrowLeft = wrap(ArrowLeftIcon);
export const ArrowRight = wrap(ArrowRightIcon);
export const ArrowUpRight = wrap(ArrowUpRightIcon);
export const BarChart3 = wrap(ChartBarIcon);
export const Bell = wrap(BellIcon);
export const BellRing = wrap(BellRingingIcon);
export const BookOpen = wrap(BookOpenIcon);
export const Bookmark = wrap(BookmarkSimpleIcon);
export const Check = wrap(CheckIcon);
export const CheckCircle2 = wrap(CheckCircleIcon);
export const ChevronLeft = wrap(CaretLeftIcon);
export const ChevronRight = wrap(CaretRightIcon);
export const ChevronUp = wrap(CaretUpIcon);
export const ChevronDown = wrap(CaretDownIcon);
export const Coins = wrap(CoinsIcon);
export const Compass = wrap(CompassIcon);
export const Copy = wrap(CopyIcon);
export const CreditCard = wrap(CreditCardIcon);
export const Crown = wrap(CrownSimpleIcon);
export const ExternalLink = wrap(ArrowSquareOutIcon);
export const Eye = wrap(EyeIcon);
export const EyeOff = wrap(EyeSlashIcon);
export const Film = wrap(FilmSlateIcon);
export const Flame = wrap(FireIcon);
export const Gauge = wrap(GaugeIcon);
export const Gift = wrap(GiftIcon);
export const Heart = wrap(HeartIcon);
export const Home = wrap(HouseSimpleIcon);
export const LifeBuoy = wrap(LifebuoyIcon);
export const Loader2 = wrap(CircleNotchIcon);
export const Lock = wrap(LockSimpleIcon);
export const LogOut = wrap(SignOutIcon);
export const Mail = wrap(EnvelopeSimpleIcon);
export const MessageCircle = wrap(ChatCircleIcon);
export const MessageCircleQuestion = wrap(ChatCircleDotsIcon);
export const MessageSquare = wrap(ChatsIcon);
export const Monitor = wrap(MonitorIcon);
export const Play = wrap(PlayIcon);
export const Pause = wrap(PauseIcon);
export const Plus = wrap(PlusIcon);
export const Receipt = wrap(ReceiptIcon);
export const RotateCcw = wrap(ArrowCounterClockwiseIcon);
export const Search = wrap(MagnifyingGlassIcon);
export const Send = wrap(PaperPlaneRightIcon);
export const Share2 = wrap(ShareNetworkIcon);
export const Shield = wrap(ShieldIcon);
export const ShieldCheck = wrap(ShieldCheckIcon);
export const Smartphone = wrap(DeviceMobileIcon);
export const Tablet = wrap(DeviceTabletIcon);
export const ThumbsDown = wrap(ThumbsDownIcon);
export const ThumbsUp = wrap(ThumbsUpIcon);
export const Trash2 = wrap(TrashIcon);
export const UserRound = wrap(UserIcon);
export const Users = wrap(UsersIcon);
export const Volume2 = wrap(SpeakerHighIcon);
export const VolumeX = wrap(SpeakerSlashIcon);
export const X = wrap(XIcon);
export const LayoutGrid = wrap(SquaresFourIcon);
export const Menu = wrap(ListIcon);
export const Flag = wrap(FlagIcon);
export const MoreHorizontal = wrap(DotsThreeIcon);
export const Reply = wrap(ArrowBendUpLeftIcon);
export const Settings = wrap(GearSixIcon);
export const Globe = wrap(GlobeIcon);
export const Download = wrap(DownloadSimpleIcon);
export const Key = wrap(KeyIcon);
export const Baby = wrap(BabyIcon);
export const Info = wrap(InfoIcon);
export const Sparkle = wrap(SparkleIcon);
export const Building = wrap(BuildingsIcon);
export const Briefcase = wrap(BriefcaseIcon);
export const Newspaper = wrap(NewspaperIcon);
export const Accessibility = wrap(PersonArmsSpreadIcon);
export const Scale = wrap(ScalesIcon);
export const Clock = wrap(ClockIcon);
export const History = wrap(ClockCounterClockwiseIcon);
export const Laptop = wrap(LaptopIcon);
export const Wallet = wrap(WalletIcon);
export const Subtitles = wrap(SubtitlesIcon);
export const Smile = wrap(SmileyIcon);
export const SkipForward = wrap(SkipForwardIcon);
export const UserCircle = wrap(UserCircleIcon);
export const Upload = wrap(UploadSimpleIcon);
export const Link2 = wrap(LinkSimpleIcon);
export const Calendar = wrap(CalendarBlankIcon);
export const Pencil = wrap(PencilSimpleIcon);
export const Rocket = wrap(RocketLaunchIcon);
export const Star = wrap(StarIcon);
export const Archive = wrap(ArchiveIcon);
export const DotsSix = wrap(DotsSixVerticalIcon);
export const Megaphone = wrap(MegaphoneIcon);
export const Images = wrap(ImagesIcon);
export const ListNumbers = wrap(ListNumbersIcon);
export const ChartLine = wrap(ChartLineUpIcon);
export const Timer = wrap(TimerIcon);
export const Handshake = wrap(HandshakeIcon);
