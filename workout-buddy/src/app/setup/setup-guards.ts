import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { PlayerStore } from '../data/player-store';

/** Allows the route when setup is done or not, as `wanted`, and otherwise redirects. */
function whenSetUp(wanted: boolean, otherwise: string): CanActivateFn {
  return () => {
    const router = inject(Router);
    return inject(PlayerStore)
      .isSetUp()
      .then((setUp) => setUp === wanted || router.parseUrl(otherwise))
      .catch((error) => {
        // Let the page open and report the storage problem, rather than showing nothing.
        console.error(error);
        return true;
      });
  };
}

export const needsSetup = whenSetUp(true, '/setup');
export const firstLaunchOnly = whenSetUp(false, '/today');
