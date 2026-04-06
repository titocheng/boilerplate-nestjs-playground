import { SetMetadata } from '@nestjs/common';

export const TRACK_ACTIVITY_KEY = 'trackActivity';
export const TrackActivity = (routeName?: string) =>
  SetMetadata(TRACK_ACTIVITY_KEY, routeName || true);
