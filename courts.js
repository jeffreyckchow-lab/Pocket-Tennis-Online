// Photo courts that come with the page, next to the ones in the data file. They have no 3D stadium.
// friction, elasticity and speed drive the bounce as for the other courts (speed: Indian Wells -1, Australian Open -0.25, US Open 0.25).
// cam = the camera that took the picture: focal length in px of a 960 x 540 copy, pitch, height, distance, offset, yaw.
export const MORE = [
  { id: '11', name: 'Paris Masters', speed: 0.6, friction: 0.58, elasticity: 0.81, cam: [2615.2, 0.211129, 11.3013, 51.9344, -0.0321357, 0.000789297] },
  { id: '12', name: 'Beijing', speed: -0.7, friction: 0.57, elasticity: 0.84, cam: [1151.81, 0.351337, 9.7371, 32.0362, -0.038397, 0.00151866] },
  { id: '13', name: 'Shanghai', speed: 0.3, friction: 0.58, elasticity: 0.82, cam: [1371.71, 0.286526, 8.59861, 32.6235, 0.0216783, -0.00035886] },
].map(c => ({ surface: 'hard', lines: false, photoOnly: true, image: `photo-${c.id}.jpg`, thumb: `photo-${c.id}-s.jpg`, net: `net-${c.id}.webp`, ...c }));
