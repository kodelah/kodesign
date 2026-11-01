export default { name: 'Broken', groups: [{ id: 'broken', title: 'Broken', flows: [
{ key: 'throws', title: 'Throws', app: 'screens/throws', frames: [{ id: 'X-1', name: 'Boom', view: 'boom' }] },
{ key: 'misscss', title: 'Missing CSS', app: 'screens/missing-css', frames: [{ id: 'X-2', name: 'No CSS', view: 'nocss' }] }
] }] };
