// Photo courts that come with the page, next to the ones in the data file. They have no 3D stadium.
// friction, elasticity and speed drive the bounce as for the other courts (speed: Indian Wells -1, Australian Open -0.25, US Open 0.25).
// cam = the camera that took the picture: focal length in px of a 960 x 540 copy, pitch, height, distance, offset, yaw.
export const MORE = [
  { id: '11', name: 'Paris Masters', speed: 0.6, friction: 0.58, elasticity: 0.81, cam: [938.523, 0.317603, 6.10364, 24.5437, -0.0706877, 0.00123828] },
  { id: '12', name: 'Beijing', speed: -0.7, friction: 0.57, elasticity: 0.84, cam: [1172.69, 0.333761, 9.96445, 31.8939, -0.17093, 0.0069526] },
  { id: '13', name: 'Shanghai', speed: 0.3, friction: 0.58, elasticity: 0.82, cam: [1309.43, 0.301977, 8.70219, 33.2719, -0.0494259, 0.00350016] },
].map(c => ({ surface: 'hard', lines: false, photoOnly: true, image: `photo-${c.id}.jpg`, thumb: `photo-${c.id}-s.jpg`, ...c }));
