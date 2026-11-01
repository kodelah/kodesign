// The only file that describes the canvas. Layout is computed; never add coordinates.
export default {
  name: 'My App',
  frame: { w: 390, h: 760 },
  styles: ['tokens.css', 'styles.css'],
  groups: [
    {
      id: 'app',
      title: 'App',
      flows: [
        {
          key: 'sample',
          title: 'Sample',
          subtitle: 'S-01 to S-02',
          app: 'screens/sample',
          frames: [
            { id: 'S-01', name: 'Welcome', view: 'welcome', note: 'A sample flow. Replace it with your own screens.' },
            { id: 'S-02', name: 'Home', view: 'home' },
          ],
          edges: [{ from: 'welcome', to: 'home', label: 'Get started' }],
        },
      ],
    },
  ],
  links: [],
  system: [{ file: 'system/button.html', name: 'Button' }],
};
