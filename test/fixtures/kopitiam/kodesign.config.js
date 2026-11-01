export default {
  name: 'Kopitiam Demo',
  frame: { w: 390, h: 760 },
  styles: ['tokens.css'],
  groups: [
    { id: 'customer', title: 'Customer App', flows: [
      { key: 'order', title: 'Kopitiam · Order', subtitle: 'K-01 to K-06', app: 'screens/kopitiam',
        frames: [
          { id: 'K-01', name: 'Splash', view: 'splash' },
          { id: 'K-02', name: 'Menu', view: 'menu' },
          { id: 'K-03', name: 'Cart', view: 'cart' },
          { id: 'K-04', name: 'Pay', view: 'pay', note: 'Demo payment always succeeds. Methods are placeholders.' },
          { id: 'K-05', name: 'Enjoy', view: 'done' },
          { id: 'K-06', name: 'Login', view: 'login', row: 1, col: 0 },
        ],
        edges: [
          { from: 'splash', to: 'menu', label: 'Order now' },
          { from: 'menu', to: 'cart', label: 'Add to cart' },
          { from: 'cart', to: 'pay', label: 'Checkout' },
          { from: 'pay', to: 'done' },
          { from: 'cart', to: 'menu', alt: true, label: 'Add more', fromSide: 'bottom', toSide: 'bottom' },
          { from: 'splash', to: 'login', alt: true, label: 'Log in', fromSide: 'bottom', toSide: 'top' },
          { from: 'login', to: 'menu', alt: true, label: 'Welcome back', fromSide: 'right', toSide: 'bottom' },
        ] },
      { key: 'loyalty', title: 'Kopitiam · Loyalty', subtitle: 'K-07 to K-09', app: 'screens/kopitiam',
        frames: [
          { id: 'K-07', name: 'Stamp Card', view: 'stamps' },
          { id: 'K-08', name: 'Reward', view: 'reward' },
          { id: 'K-09', name: 'Redeemed', view: 'redeemed' },
        ],
        edges: [
          { from: 'stamps', to: 'reward', label: '10 stamps' },
          { from: 'reward', to: 'redeemed', label: 'Redeem' },
        ] },
    ] },
    { id: 'barista', title: 'Barista App', flows: [
      { key: 'queue', title: 'Barista · Queue', subtitle: 'B-01 to B-03', app: 'screens/kopitiam',
        frames: [
          { id: 'B-01', name: 'Orders', view: 'orders', note: 'Orders arrive here the moment a customer pays (K-04).' },
          { id: 'B-02', name: 'Brew', view: 'brew' },
          { id: 'B-03', name: 'Handoff', view: 'handoff' },
        ],
        edges: [
          { from: 'orders', to: 'brew', label: 'Start brewing' },
          { from: 'brew', to: 'handoff', label: 'Mark ready' },
          { from: 'handoff', to: 'orders', alt: true, label: 'Next order', fromSide: 'bottom', toSide: 'bottom' },
        ] },
    ] },
  ],
  links: [
    { from: 'order', to: 'loyalty', label: 'Order complete · earn a stamp', fromView: 'done', toView: 'stamps' },
    { from: 'order', to: 'queue', label: 'Order hits the barista queue', fromView: 'done', toView: 'orders' },
  ],
  system: [{ file: 'system/button.html', name: 'Button' }],
};
