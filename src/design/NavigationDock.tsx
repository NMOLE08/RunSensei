import React from 'react';
import { Image } from 'react-native';

const icons = {
  home: [require('./icons/home.png'), require('./icons/home-selected.png')],
  tracker: [require('./icons/tracker.png'), require('./icons/tracker-selected.png')],
  plan: [require('./icons/plan.png'), require('./icons/plan-selected.png')],
  history: [require('./icons/history.png'), require('./icons/history-selected.png')],
};

export const dockOptions = {
  tabBarStyle: {
    backgroundColor: 'white',
    marginHorizontal: 12,
    borderRadius: 32,
    height: 68,
    borderTopWidth: 0,
    shadowColor: '#B83B08',
    shadowOffset: {width: 0, height: 2},
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 4,
  },
  tabBarItemStyle: {
    borderRadius: 27,
    overflow: 'hidden',
    marginHorizontal: 1,
  },
  tabBarLabelPosition: 'below-icon',
  tabBarActiveTintColor: '#B83B08',
  tabBarInactiveTintColor: '#66625E',
  tabBarActiveBackgroundColor: '#FFE9DB',
  tabBarInactiveBackgroundColor: 'transparent',
  tabBarLabelStyle: {
    fontSize: 11.5,
    fontWeight: '600',
  },
} as const;

export function dockIcon(name: 'home' | 'tracker' | 'plan' | 'history') {
  return ({ focused }: { focused: boolean }) => {
    const icon = icons[name][focused ? 1 : 0];
    return (
      <Image
        source={icon}
        style={{ width: 24, height: 24, tintColor: focused ? dockOptions.tabBarActiveTintColor : dockOptions.tabBarInactiveTintColor }}
        accessible={false}
        importantForAccessibility="no"
        accessibilityElementsHidden={true}
      />
    );
  };
}