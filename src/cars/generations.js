// Stable leaderboard IDs. The original six packages all ran on one
// SF-25 platform. Keep untagged records and old personal traces in 2025.
export const generations={
  apex:{name:'GZone 27',year:2026,make:'Ferrari',type:'SF-26'},
  sf25:{name:'SF-25',year:2025,make:'Ferrari',type:'SF-25'},
  rb19:{name:'RB19',year:2023,make:'Red Bull',type:'RB19'},
  rb9:{name:'RB9',year:2013,make:'Red Bull',type:'RB9'},
  mp427:{name:'MP4-27',year:2012,make:'McLaren',type:'MP4-27'},
  bgp001:{name:'BGP 001',year:2009,make:'Brawn GP',type:'BGP 001'},
  f2004:{name:'F2004',year:2004,make:'Ferrari',type:'F2004'},
  mp44:{name:'MP4/4',year:1988,make:'McLaren',type:'MP4/4'}
};
export const modelOf=vehicle=>vehicle?.model??'sf25';
export const carCaption=id=>generations[id]?generations[id].year+' · '+generations[id].name:'旧版';
