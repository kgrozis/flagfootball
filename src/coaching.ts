export const OFFENSE_STRATEGIES={
  balanced:{label:'Balanced',description:'Standard passing and running.',pass:1,run:1},
  air:{label:'Air Attack',description:'Faster throws and routes; slower runs.',pass:1.12,run:.92},
  ground:{label:'Ground Control',description:'Faster ball carriers on handoffs; slower passing.',pass:.92,run:1.12},
} as const;
export const DEFENSE_STRATEGIES={
  balanced:{label:'Balanced',description:'Standard rush, coverage and flag pulling.',rush:1,coverage:1,flags:1},
  pressure:{label:'Pressure',description:'Faster QB rush; less effective pass coverage.',rush:1.16,coverage:.89,flags:1},
  contain:{label:'Contain',description:'Better flag pulls; slower QB rush.',rush:.90,coverage:.98,flags:1.16},
  ballhawk:{label:'Ball Hawk',description:'Better pass breakups and picks; weaker flag pulls.',rush:.94,coverage:1.18,flags:.90},
} as const;
export type OffenseStrategy=keyof typeof OFFENSE_STRATEGIES;
export type DefenseStrategy=keyof typeof DEFENSE_STRATEGIES;
